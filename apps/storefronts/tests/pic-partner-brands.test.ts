/* PIC-PARTNER-BRANDS (ClickUp z8uq9mv5h4, frontend): the Santé products / Partner brands switch of the member Product Information Center, the Partner brand label,
   the "View on Santé shop" link and the "Details coming soon" empty state of an info-only product. The Django answers are faked with the contract agreed with the backend branch. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { picDetailPage } from "../src/lib/pic-detail-flow.ts";
import { catalogHref, parseQuery } from "../src/views/sante/pic-catalog.ts";
import { shopUrl } from "../src/lib/pic-shop.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const BLOB = "https://abc123.public.blob.vercel-storage.com/pic/a.png";
const SHOP = "https://partner.mysante.com/shop/premium/product/storefront-sphb02001";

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
const dashOf = (f: ReturnType<typeof fake>, url: string): Dash => ({
  site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: { ios: "", android: "", fallback: "https://app.example.test/sante" },
  call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
});
const ok = (body: unknown): Reply => ({ status: 200, body });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const base = () => ({ "member/me": [ME], "member/pack": [FREE] });
const mainOf = (body: string): string => body.slice(body.indexOf('<main class="main">'), body.indexOf("</main>"));
const NO_ORDERING = /price|add to cart|add-to-cart|checkout|quantity|in stock|buy now|basket|₱|PHP/i;
const HOME = "http://www.santetest.com/dashboard/products/";

const PROD = (slug: string, over: Record<string, unknown> = {}) => ({
  slug, name: `Sample ${slug}`, variant_label: "", packaging: "30 caps", short_description: "", image: { url: BLOB, alt: slug }, badge: null, category: "beauty",
  is_sample: false, partner_brand: false, info_only: false, shop_url: SHOP, ...over,
});
const CATALOG = (over: Record<string, unknown> = {}) => ({
  categories: [{ slug: "all", name: "All Products", icon: "leaf", count: 2 }, { slug: "beauty", name: "Beauty", icon: "sparkle", count: 1 }],
  selected: "all", banner: null, tab: "sante", tabs: { sante: 12, partner: 9 }, total: 2, products: [PROD("alpha"), PROD("beta")], ...over,
});
const catalog = async (body: unknown, url = HOME, path = "") => {
  const f = fake({ ...base(), "member/pic/catalog": [ok(body)] });
  const r = await picCatalogPage(dashOf(f, url), path);
  return { f, r, html: await r.text() };
};

test("tab parsing: ?tab=partner selects Partner brands; absent or any other value is Santé products", () => {
  assert.equal(parseQuery(new URLSearchParams("tab=partner"))?.tab, "partner");
  assert.equal(parseQuery(new URLSearchParams(""))?.tab, "sante");
  assert.equal(parseQuery(new URLSearchParams("tab=sante"))?.tab, "sante");
  assert.equal(parseQuery(new URLSearchParams("tab=%3Cx%3E"))?.tab, "sante");
});

test("catalogHref carries the tab only for partner, with the category path, search and sort", () => {
  assert.equal(catalogHref("all"), "/dashboard/products/");
  assert.equal(catalogHref("all", "", "featured", "partner"), "/dashboard/products/?tab=partner");
  assert.equal(catalogHref("beauty", "gluta", "name_asc", "partner"), "/dashboard/products/category/beauty/?tab=partner&q=gluta&sort=name_asc");
  assert.equal(catalogHref("beauty", "gluta", "name_asc"), "/dashboard/products/category/beauty/?q=gluta&sort=name_asc");
});

test("Santé tab (default): the switch row is above the search and sort, labels carry the counts, Santé is current, no tab is sent to Django", async () => {
  const { html, f } = await catalog(CATALOG());
  assert.match(html, /<nav class="pic-switch" aria-label="Product list" data-pic-switch>/);
  assert.match(html, /<a class="pic-switch-opt is-on" href="\/dashboard\/products\/" aria-current="page" data-pic-tab="sante">Santé products \(12\)<\/a>/);
  assert.match(html, /<a class="pic-switch-opt" href="\/dashboard\/products\/\?tab=partner" data-pic-tab="partner">Partner brands \(9\)<\/a>/);
  assert.equal((html.match(/data-pic-switch/g) ?? []).length, 1);
  assert.ok(html.indexOf("data-pic-switch") < html.indexOf('id="pic-form"'), "the switch is above the search form");
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.doesNotMatch(html, /name="tab"/);
  assert.doesNotMatch(html, /Partner brand<\/span>/); // no card label on a Santé product
  assert.doesNotMatch(mainOf(html), NO_ORDERING);
});

test("Partner tab: tab=partner is sent to Django, kept in the search form, sort-free links, categories and Clear search; cards get the Partner brand label", async () => {
  const body = CATALOG({ tab: "partner", categories: [{ slug: "all", name: "All Products", icon: "leaf", count: 1 }, { slug: "beauty", name: "Beauty", icon: "sparkle", count: 1 }, { slug: "drinks", name: "Drinks", icon: "cup", count: 0 }], products: [PROD("gluta", { partner_brand: true })], total: 1 });
  const { html, f } = await catalog(body, `${HOME}?tab=partner&q=gluta&sort=name_asc`);
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN, q: "gluta", sort: "name_asc", tab: "partner" });
  assert.match(html, /<a class="pic-switch-opt is-on" href="\/dashboard\/products\/\?tab=partner&amp;q=gluta&amp;sort=name_asc" aria-current="page" data-pic-tab="partner">Partner brands \(9\)<\/a>/);
  assert.match(html, /<a class="pic-switch-opt" href="\/dashboard\/products\/\?q=gluta&amp;sort=name_asc" data-pic-tab="sante">Santé products \(12\)<\/a>/);
  assert.match(html, /<input type="hidden" name="tab" value="partner">/);
  assert.match(html, /href="\/dashboard\/products\/category\/beauty\/\?tab=partner&amp;q=gluta&amp;sort=name_asc"/);
  assert.match(html, /Drinks<\/span>/);
  assert.match(html, /<span class="pic-badge pic-partner" data-partner-brand>Partner brand<\/span>/);
  assert.equal((html.match(/data-partner-brand/g) ?? []).length, 1);
});

test("Partner tab with no results keeps the switch and a Clear search link on the same tab", async () => {
  const { html } = await catalog(CATALOG({ tab: "partner", products: [], total: 0 }), `${HOME}?tab=partner&q=zzz`);
  assert.match(html, /data-pic-switch/);
  assert.match(html, /<a class="pic-btn" href="\/dashboard\/products\/\?tab=partner">Clear search<\/a>/);
});

test("an older backend with no tabs still draws the switch (counts 0), and a failed read draws it without counts", async () => {
  const old: Record<string, unknown> = CATALOG();
  delete old.tabs; delete old.tab;
  const a = await catalog(old);
  assert.match(a.html, /Santé products \(0\)/);
  const f = fake({ ...base(), "member/pic/catalog": [{ status: 500, body: {} }] });
  const r = await picCatalogPage(dashOf(f, `${HOME}?tab=partner`));
  const html = await r.text();
  assert.equal(r.status, 503);
  assert.match(html, />Partner brands<\/a>/);
  assert.match(html, /href="\/dashboard\/products\/\?tab=partner">Try again/);
});

const PRODUCT = (over: Record<string, unknown> = {}) => ({
  slug: "choco-barley", name: "Choco Barley", variant_label: "", packaging: "15 g x 10 sachets", tagline: "", short_description: "",
  category: { slug: "specialty-drinks", name: "Specialty Drinks" }, breadcrumbs: [], gallery: [], highlights: [], advantages: [], quick_facts: [],
  order: { url: null, enabled: false, note: "" }, about: null, health: null, ingredients: null, usage: null, quality: null, research: null, faqs: [], distributor: null,
  downloads: [], related: [], store_articles: [], media_library: [], partner_brand: false, info_only: false, shop_url: SHOP, ...over,
});
const detail = async (over: Record<string, unknown>) => {
  const f = fake({ ...base(), "member/pic/products/choco-barley": [ok(PRODUCT(over))] });
  const r = await picDetailPage(dashOf(f, "http://www.santetest.com/dashboard/products/choco-barley/"), "choco-barley");
  return r.text();
};
const tabIds = (body: string): string[] => [...body.matchAll(/role="tab" id="pic-tab-([a-z]+)"/g)].map((m) => m[1]);

test("shopUrl accepts only https partner.mysante.com /shop/premium/product/storefront-<code>", () => {
  assert.equal(shopUrl(SHOP), SHOP);
  for (const bad of [
    "", null, undefined, 5, "http://partner.mysante.com/shop/premium/product/storefront-sphb02001", "https://mysante.com/shop/premium/product/storefront-sphb02001",
    "https://partner.mysante.com.evil.test/shop/premium/product/storefront-x", "https://partner.mysante.com@evil.test/shop/premium/product/storefront-x",
    "https://partner.mysante.com:8443/shop/premium/product/storefront-x", "https://partner.mysante.com/p/storefront-sphb02001", "https://partner.mysante.com/shop/premium/product/storefront-",
    "https://partner.mysante.com/shop/premium/product/other-sphb02001", `${SHOP}?ref=abc`, `${SHOP}#x`, "javascript:alert(1)", `${SHOP}"onmouseover="x`, "https://partner.mysante.com/shop/premium/product/storefront-a/b",
  ]) assert.equal(shopUrl(bad), "", String(bad));
});

test("View on Santé shop: on every product with a valid address, new tab, noopener noreferrer, separate from the order button", async () => {
  for (const partner_brand of [false, true]) {
    const body = await detail({ partner_brand });
    assert.match(body, /<a class="pic-shop-link" href="https:\/\/partner\.mysante\.com\/shop\/premium\/product\/storefront-sphb02001" target="_blank" rel="noopener noreferrer">View on Santé shop/);
    assert.match(body, /Order in the Santé Mobile App/); // the order button is untouched
    assert.match(body, /Orders are placed in the Santé Mobile App\./);
    assert.ok(!/class="pic-order"[^>]*partner\.mysante\.com/.test(body), "the shop link is never the order button");
  }
});

test("View on Santé shop: an invalid or missing address draws no link", async () => {
  for (const shop_url of [null, "", "https://evil.test/shop/premium/product/storefront-x", "http://partner.mysante.com/shop/premium/product/storefront-x", "https://partner.mysante.com/p/storefront-x"]) {
    const body = await detail({ shop_url });
    assert.doesNotMatch(body, /View on Santé shop|pic-shop/);
  }
});

test("Partner brand label on the detail hero and breadcrumbs back to the Partner brands tab; none for a Santé product", async () => {
  const p = await detail({ partner_brand: true });
  assert.match(p, /<p class="pic-badge pic-partner pic-partner-hero" data-partner-brand>Partner brand<\/p>/);
  assert.match(p, /<li><a href="\/dashboard\/products\/\?tab=partner">Products<\/a><\/li>/);
  assert.match(p, /<a href="\/dashboard\/products\/category\/specialty-drinks\/\?tab=partner">Specialty Drinks<\/a>/);
  const s = await detail({});
  assert.doesNotMatch(s, /data-partner-brand/);
  assert.match(s, /<li><a href="\/dashboard\/products\/">Products<\/a><\/li>/);
});

test("Details coming soon: only an info-only product shows Nutrition Facts and How to Use, with the empty state; no price or stock, the photo placeholder shows", async () => {
  const body = await detail({ info_only: true, partner_brand: true });
  assert.deepEqual(tabIds(body), ["overview", "ingredients", "usage", "media"]);
  assert.equal((body.match(/Details coming soon/g) ?? []).length, 2);
  assert.match(body, /data-pic-panel="ingredients"[^>]*hidden[\s\S]*?<h2 id="pic-nut-soon-h">Nutrition Facts<\/h2><p class="pic-soon">Details coming soon<\/p>/);
  assert.match(body, /<h2 id="pic-use-soon-h">How to Use<\/h2><p class="pic-soon">Details coming soon<\/p>/);
  assert.match(body, /Photo coming soon/);
  assert.doesNotMatch(mainOf(body), /add to cart|checkout|<form|basket|₱|PHP|\bprice\b|quantity|in stock/i);
  const deep = await detail({ info_only: true });
  assert.ok(deep.includes('id="pic-tab-usage"'));
});

test("Details coming soon: not for a normal product with empty content (tabs stay hidden), and an info-only product with real content shows it", async () => {
  const normal = await detail({});
  assert.deepEqual(tabIds(normal), ["overview", "media"]);
  assert.doesNotMatch(normal, /Details coming soon/);
  const filled = await detail({ info_only: true, usage: { steps: [], recommended: "Take as directed on the label.", storage: "", precautions: [] } });
  assert.equal((filled.match(/Details coming soon/g) ?? []).length, 1); // only Nutrition Facts is empty
  assert.match(filled, /Take as directed on the label\./);
});

/* A partner display group (Nutri-del: one card, flavours as options): the card and the page keep the Partner brand label; each flavour is its own page with its own shop link. */
const FLAVOURS = [["apple", "Apple, Banana & Carrots", "spho05007"], ["squash", "Squash, Carrots", "spho05011"]] as const;
const GROUP = (selected: string) => ({
  slug: "nutri-del", title: "Nutri-del Instant Cereal", description: "", selected: `nutri-${selected}`, default: "nutri-apple",
  option_groups: [{ key: "flavor", label: "Flavor", values: FLAVOURS.map(([k, label]) => ({ key: k, label })) }],
  items: FLAVOURS.map(([k]) => ({ slug: `nutri-${k}`, options: { flavor: k } })),
});

test("partner display group: one card with the cue and the Partner brand label; each flavour's page shows its own shop link and the label", async () => {
  const card = PROD("nutri-apple", { partner_brand: true, name: "Nutri-del Instant Cereal", group: { slug: "nutri-del", title: "Nutri-del Instant Cereal", cue: "6 flavors", count: 6 } });
  const { html } = await catalog(CATALOG({ tab: "partner", products: [card], total: 1 }), `${HOME}?tab=partner`);
  assert.equal((html.match(/class="pic-li"/g) ?? []).length, 1);
  assert.match(html, /data-partner-brand>Partner brand<[\s\S]*6 flavors/);
  for (const [k, , code] of FLAVOURS) {
    const slug = `nutri-${k}`;
    const f = fake({ ...base(), [`member/pic/products/${slug}`]: [ok(PRODUCT({ slug, name: "Nutri-del Instant Cereal", partner_brand: true, info_only: true, shop_url: `https://partner.mysante.com/shop/premium/product/storefront-${code}`, group: GROUP(k) }))] });
    const body = await (await picDetailPage(dashOf(f, `http://www.santetest.com/dashboard/products/${slug}/`), slug)).text();
    assert.match(body, /data-partner-brand>Partner brand</);
    assert.match(body, new RegExp(`href="https://partner\\.mysante\\.com/shop/premium/product/storefront-${code}" target="_blank" rel="noopener noreferrer">View on Santé shop`));
    assert.match(body, /data-pic-variants/);
    assert.match(body, new RegExp(`value="nutri-${k}" checked`));
  }
});

test("a search keeps working with the Enter key: the form has a hidden submit button (implicit submission), with the tab kept", async () => {
  const { html } = await catalog(CATALOG({ tab: "partner" }), `${HOME}?tab=partner`);
  assert.match(html, /<form class="ml-form" id="pic-form"[^>]*>\s*<input type="hidden" name="tab" value="partner">[\s\S]*<button class="pic-sr" type="submit" tabindex="-1" aria-hidden="true">Search<\/button>/);
});
