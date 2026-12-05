/* The member Product education pages (ClickUp z8uq9mn2c9): the index, one article, the menu paths, the App call to action. The Django
   answers are faked with the backend's shapes (apps/education). Sample text carries no health or product claims. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { productsPage } from "../src/lib/education-flow.ts";
import { BOTTOM_NAV, SECTIONS } from "../src/views/sante/member.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, over: { token?: string; url?: string; appUrl?: Dash["appUrl"] } = {}): Dash {
  const request = new Request(over.url ?? "http://www.santetest.com/dashboard/products/");
  return {
    site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: over.appUrl ?? { ios: "https://apps.example.test/ios", android: "https://apps.example.test/android", fallback: "" },
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: over.token ?? TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code = "x"): Reply => ({ status, body: { error: { code, message: "x" } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const BLOB = "https://abc123.public.blob.vercel-storage.com/education/a.png";
/** The page's own content (the member bar around it has its basket link); no price, basket, order or form on it. */
const mainOf = (body: string): string => body.slice(body.indexOf('<main class="main">'), body.indexOf("</main>"));
const NO_ORDERING = /price|add to cart|add-to-cart|checkout|<form|<button|basket|₱|PHP/i;
const base = () => ({ "member/me": [ME], "member/pack": [FREE] });

const CARD = (id: string, category: string, over: Record<string, unknown> = {}) => ({
  id, title: `Sample article ${id}`, summary: `Sample summary ${id}`, cover_url: BLOB, product: { name: `Sample Product ${id}`, category }, ...over,
});
const ARTICLES = [CARD("a1", "barley"), CARD("a2", "drinks"), CARD("a3", "barley", { title: "A <b>bold</b> title", cover_url: null })];
test("the menu: Products leads to /dashboard/products/ in the bar menu and the phone bottom bar", () => {
  assert.equal(SECTIONS.find((s) => s.key === "products")?.path, "/dashboard/products/");
  assert.equal(BOTTOM_NAV.find((n) => n.key === "products")?.path, "/dashboard/products/");
});

test("the index lists the published articles as cards with product name, title, summary and Read; no price, basket or order button", async () => {
  const f = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  const r = await productsPage(dashOf(f));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /<h1>Products<\/h1>/);
  assert.match(body, /<a class="tr-card tr-cc" href="\/dashboard\/products\/a1\/" data-article="a1">/);
  assert.match(body, /<p class="pe-product">Sample Product a1<\/p>/);
  assert.match(body, /Sample summary a2/);
  assert.match(body, /tr-btn-full">Read<\/span>/);
  assert.ok(body.includes(`src="${BLOB}"`));
  assert.match(body, /A &lt;b&gt;bold&lt;\/b&gt; title/); // owner text is escaped
  assert.doesNotMatch(body, /A <b>bold<\/b>/);
  assert.match(body, /href="\/assets\/sante\/css\/pack-education\.css\?v=[0-9a-f]{8}"/);
  assert.doesNotMatch(mainOf(body), NO_ORDERING);
  assert.deepEqual(f.calls.map((c) => c.path), ["member/me", "member/pack", "member/product-articles"]);
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN });
});

test("the four category chips are all drawn; a chip filters the cards; the active chip is marked", async () => {
  const f = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  const body = await (await productsPage(dashOf(f, { url: "http://www.santetest.com/dashboard/products/?category=barley" }))).text();
  for (const label of ["All", "Santé Barley", "Santé Special Drinks", "Santé Essentials", "Santé Beauty"]) assert.ok(body.includes(`>${label}</a>`), label);
  assert.match(body, /<a class="pe-chip" href="\/dashboard\/products\/\?category=barley" aria-current="true">/);
  assert.match(body, /data-article="a1"/);
  assert.match(body, /data-article="a3"/);
  assert.doesNotMatch(body, /data-article="a2"/);
  // a category with no article says so; an unknown category is All
  const g = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  assert.match(await (await productsPage(dashOf(g, { url: "http://www.santetest.com/dashboard/products/?category=beauty" }))).text(), /No articles in this category yet/);
  const h = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  assert.match(await (await productsPage(dashOf(h, { url: "http://www.santetest.com/dashboard/products/?category=%3Cx%3E" }))).text(), /data-article="a2"/);
});

test("no published articles: the intro and the App call to action only", async () => {
  const f = fake({ ...base(), "member/product-articles": [ok({ articles: [] })] });
  const body = await (await productsPage(dashOf(f))).text();
  assert.match(body, /Learn what each Santé product is/);
  assert.match(body, /data-sf-app-notice/);
  assert.doesNotMatch(body, /pe-chips|tr-grid|data-article/);
});

test("the App call to action uses the notice words and the configured links; with no link set the buttons are not drawn", async () => {
  const f = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  const body = await (await productsPage(dashOf(f))).text();
  assert.match(body, /<strong>Order in the Santé Mobile App<\/strong><p>Members order through the Santé Mobile App\.<\/p>/);
  assert.match(body, /<a class="btn md-app-btn" href="https:\/\/apps\.example\.test\/ios" rel="noopener" target="_blank">App Store<\/a>/);
  assert.match(body, /Google Play<\/a>/);
  assert.equal((body.match(/data-sf-app-notice/g) ?? []).length, 1); // once, under the intro
  const g = fake({ ...base(), "member/product-articles": [ok({ articles: ARTICLES })] });
  const none = await (await productsPage(dashOf(g, { appUrl: "" }))).text();
  assert.match(none, /data-sf-app-notice/);
  assert.doesNotMatch(none, /md-app-btn|App Store|Google Play/);
});

test("route auth: signed out goes to the store home and calls nothing; a 401 clears the session; a failed read says try again", async () => {
  const f = fake({});
  const out = await productsPage(dashOf(f, { token: "" }));
  assert.equal(out.status, 303);
  assert.equal(new URL(out.headers.get("location") ?? "", "http://x.test").pathname, "/");
  assert.equal(f.calls.length, 0);
  const g = fake({ ...base(), "member/product-articles": [err(401, "member_session_invalid")] });
  const gone = await productsPage(dashOf(g));
  assert.equal(gone.status, 303);
  assert.match(gone.headers.get("set-cookie") ?? "", /Max-Age=0|expires=/i);
  const h = fake({ ...base(), "member/product-articles": [err(503)] });
  assert.equal((await productsPage(dashOf(h))).status, 503);
  const i = fake({ ...base(), "member/product-articles": [ok({ nope: true })] });
  assert.equal((await productsPage(dashOf(i))).status, 503);
});
