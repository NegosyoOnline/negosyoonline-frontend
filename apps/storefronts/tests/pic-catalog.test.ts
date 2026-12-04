/* The member Product Information Center catalog (ClickUp z8uq9mq1uj, PIC FE-1): category filter, search, sort, empty, error, sample badge and
   no ordering controls. The Django answers are faked with the contract's shape (pic-member-api-contract.md section 1). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { catalogHref, parseQuery } from "../src/views/sante/pic-catalog.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const BLOB = "https://abc123.public.blob.vercel-storage.com/pic/a.png";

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
function dashOf(f: ReturnType<typeof fake>, url = "http://www.santetest.com/dashboard/products/"): Dash {
  return {
    site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: "",
    call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code = "x"): Reply => ({ status, body: { error: { code, message: "x" } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const base = () => ({ "member/me": [ME], "member/pack": [FREE] });
const mainOf = (body: string): string => body.slice(body.indexOf('<main class="main">'), body.indexOf("</main>"));
const NO_ORDERING = /price|add to cart|add-to-cart|checkout|quantity|in stock|buy now|basket|₱|PHP/i;

const CATS = [
  { slug: "all", name: "All Products", icon: "leaf", count: 3 },
  { slug: "barley", name: "Santé Barley", icon: "leaf", count: 2 },
  { slug: "beauty", name: "Santé Beauty", icon: "sparkle", count: 1 },
];
const PROD = (slug: string, over: Record<string, unknown> = {}) => ({
  slug, name: `Sample ${slug}`, variant_label: "With Stevia", packaging: "200g", short_description: `About ${slug}`,
  image: { url: BLOB, alt: `Photo of ${slug}` }, badge: null, category: "barley", is_sample: false, ...over,
});
const CATALOG = (over: Record<string, unknown> = {}) => ({
  categories: CATS, selected: "all", banner: null, products: [PROD("canister", { badge: "featured" }), PROD("pure", { badge: "new", is_sample: true }), PROD("cream", { category: "beauty", image: null })], total: 3, ...over,
});
const page = async (reply: Reply, url?: string, path = "") => {
  const f = fake({ ...base(), "member/pic/catalog": [reply] });
  const r = await picCatalogPage(dashOf(f, url), path);
  return { r, f, body: await r.text() };
};

test("the page: heading, subtitle, search, categories with counts, banner, count heading, sort, cards; calls the catalog with host and token only", async () => {
  const banner = { title: "Santé Barley", description: "Plant-based nutrition for your daily wellness routine.", image: { url: BLOB, alt: "" }, icon: "leaf" };
  const { r, f, body } = await page(ok(CATALOG({ selected: "barley", banner, total: 2, products: [PROD("canister", { badge: "featured" }), PROD("pure")] })), "http://www.santetest.com/dashboard/products/?category=barley");
  assert.equal(r.status, 200);
  assert.match(body, /<h1 class="pic-h1">Product Information Center<\/h1>/);
  assert.match(body, /Learn, understand and explore the complete range of Santé products\./);
  assert.match(body, /placeholder="Search products\.\.\."/);
  assert.match(body, /<h2 class="pic-cats-h">Product Categories<\/h2>/);
  assert.match(body, /<a class="pic-cat is-on" href="\/dashboard\/products\/category\/barley\/" data-category="barley" aria-current="page">[\s\S]*Santé Barley<\/span><span class="pic-cat-n">\(2\)<\/span>/);
  assert.match(body, /href="\/dashboard\/products\/" data-category="all"/);
  assert.match(body, /<h2>Santé Barley<\/h2><p>Plant-based nutrition/);
  assert.match(body, /Products in Santé Barley \(2\)/);
  assert.match(body, /Sort by:/);
  for (const label of ["Featured", "Product Name A to Z", "Product Name Z to A", "Recently Added"]) assert.ok(body.includes(`>${label}</option>`), label);
  assert.match(body, /data-product="canister"[\s\S]*Sample canister[\s\S]*200g · With Stevia[\s\S]*About canister[\s\S]*View Product Info/);
  assert.match(body, /href="\/dashboard\/products\/canister\/"/);
  assert.match(body, /data-badge="featured">Featured</);
  assert.deepEqual(f.calls.map((c) => c.path), ["member/me", "member/pack", "member/pic/catalog"]);
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN, category: "barley" });
  assert.doesNotMatch(mainOf(body), NO_ORDERING);
  assert.doesNotMatch(body, /autofocus/);
});

test("category filter: the path category and ?category= both reach Django; All sends none; a bad slug is the neutral page", async () => {
  const a = await page(ok(CATALOG({ selected: "beauty", total: 1, products: [PROD("cream", { category: "beauty" })] })), "http://www.santetest.com/dashboard/products/category/beauty/", "beauty");
  assert.deepEqual(a.f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN, category: "beauty" });
  assert.match(a.body, /Products in Santé Beauty \(1\)/);
  assert.match(a.body, /action="\/dashboard\/products\/category\/beauty\/"/);
  const all = await page(ok(CATALOG()));
  assert.deepEqual(all.f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.match(all.body, /Products in All Products \(3\)/);
  const bad = await page(ok(CATALOG()), "http://www.santetest.com/dashboard/products/?category=%3Cx%3E");
  assert.equal(bad.r.status, 404);
  assert.equal(bad.f.calls.length, 2); // never asks Django
  const unknown = await page(err(404, "not_found"), "http://www.santetest.com/dashboard/products/?category=nope");
  assert.equal(unknown.r.status, 404);
});

test("search: q is trimmed and sent; the box keeps it; results heading; category links and the form keep the state", async () => {
  const { f, body } = await page(ok(CATALOG({ selected: "barley", total: 1, products: [PROD("pure")] })), "http://www.santetest.com/dashboard/products/category/barley/?q=%20%20barley%20%20grass%20&sort=name_desc", "barley");
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN, category: "barley", q: "barley grass", sort: "name_desc" });
  assert.match(body, /<input id="pic-q" class="pic-q" type="search" name="q" value="barley grass"/);
  assert.match(body, /Results for “barley grass” in Santé Barley \(1\)/);
  assert.match(body, /href="\/dashboard\/products\/category\/beauty\/\?q=barley\+grass&amp;sort=name_desc"/);
  assert.match(body, /<option value="name_desc" selected>/);
});

test("search text is escaped, never HTML", async () => {
  const { body } = await page(ok(CATALOG({ products: [] , total: 0 })), "http://www.santetest.com/dashboard/products/?q=%22%3E%3Cscript%3Ealert(1)%3C/script%3E");
  assert.doesNotMatch(body, /<script>alert/);
  assert.match(body, /value="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/);
});

test("sort: each of the four values is sent; featured and unknown values are not", async () => {
  for (const s of ["name_asc", "name_desc", "recent"]) {
    const { f } = await page(ok(CATALOG()), `http://www.santetest.com/dashboard/products/?sort=${s}`);
    assert.equal(f.calls[2].body.sort, s);
  }
  for (const s of ["featured", "price_asc", ""]) {
    const { f, body } = await page(ok(CATALOG()), `http://www.santetest.com/dashboard/products/?sort=${s}`);
    assert.equal("sort" in f.calls[2].body, false, s);
    assert.match(body, /<option value="featured" selected>/);
  }
});

test("empty states: a search with no match offers Clear search; a catalog with nothing published says so", async () => {
  const none = await page(ok(CATALOG({ products: [], total: 0 })), "http://www.santetest.com/dashboard/products/?q=zzz");
  assert.equal(none.r.status, 200);
  assert.match(none.body, /data-pic-empty[\s\S]*No products match your search/);
  assert.match(none.body, /href="\/dashboard\/products\/">Clear search<\/a>/);
  assert.doesNotMatch(none.body, /class="pic-grid"/);
  const bare = await page(ok(CATALOG({ categories: [], products: [], total: 0 })));
  assert.match(bare.body, /Product information will appear here once products are published\./);
  assert.match(bare.body, /data-pic-state="empty-catalog"/);
});

test("error state: a failed read keeps the page frame with Try again (503); a 401 clears the session; a 404 is the neutral page", async () => {
  const failed = await page(err(500));
  assert.equal(failed.r.status, 503);
  assert.match(failed.body, /data-pic-error[\s\S]*We could not load the products just now[\s\S]*Try again/);
  assert.match(failed.body, /Product Information Center/);
  const out = await page(err(401, "member_session_invalid"));
  assert.equal(out.r.status, 303);
  assert.equal(out.r.headers.get("location"), "/");
  const gone = await page(err(404, "not_found"));
  assert.equal(gone.r.status, 404);
  const wrong = await page(ok({ categories: "x" }));
  assert.equal(wrong.r.status, 503); // a wrong-shaped answer is a failed read
});

test("badges: Featured and New only; the sample badge reads exactly; a missing or foreign image is a placeholder, never a broken link", async () => {
  const { body } = await page(ok(CATALOG({ products: [PROD("a", { badge: "featured" }), PROD("b", { badge: "new", is_sample: true }), PROD("c", { badge: "popular" }), PROD("d", { image: { url: "http://evil.test/x.png", alt: "" } })], total: 4 })));
  assert.match(body, /data-badge="featured">Featured</);
  assert.match(body, /data-badge="new">New</);
  assert.doesNotMatch(body, /Most Popular|popular/i);
  assert.equal((body.match(/data-sample>Development sample: not verified</g) ?? []).length, 1);
  assert.ok(body.includes(`src="${BLOB}" alt="Photo of a"`));
  assert.doesNotMatch(body, /evil\.test/);
  assert.match(body, /pic-pimg-ph/);
});

test("owner text is escaped in names, descriptions and the banner", async () => {
  const { body } = await page(ok(CATALOG({ banner: { title: "<b>Hi</b>", description: "<i>x</i>", image: null, icon: "leaf" }, products: [PROD("a", { name: "A <b>bold</b>", short_description: "<script>1</script>" })], total: 1 })));
  assert.doesNotMatch(body, /<b>bold|<script>1|<b>Hi|<i>x/);
  assert.match(body, /A &lt;b&gt;bold&lt;\/b&gt;/);
});

test("address helpers: catalogHref and parseQuery", () => {
  assert.equal(catalogHref("all"), "/dashboard/products/");
  assert.equal(catalogHref("barley", "a b", "recent"), "/dashboard/products/category/barley/?q=a+b&sort=recent");
  assert.deepEqual(parseQuery(new URLSearchParams("category=barley&q=%20x%20&sort=bad")), { category: "barley", q: "x", sort: "featured" });
  assert.equal(parseQuery(new URLSearchParams("category=Bad_Slug")), null);
  assert.equal(parseQuery(new URLSearchParams("category=x"), "barley")?.category, "barley"); // the path wins
});
