/* The member Product Information Center catalog (ClickUp z8uq9mq1uj, PIC FE-1): category filter, search, sort, empty, error, sample badge and
   no ordering controls. The Django answers are faked with the contract's shape (pic-member-api-contract.md section 1). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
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

test("the page: Partnership hero (category banner), side menu with counts, Products card with search and sort, count heading, cards; calls the catalog with host and token only", async () => {
  const banner = { title: "Santé Barley", description: "Plant-based nutrition for your daily wellness routine.", image: { url: BLOB, alt: "" }, icon: "leaf" };
  const { r, f, body } = await page(ok(CATALOG({ selected: "barley", banner, total: 2, products: [PROD("canister", { badge: "featured" }), PROD("pure")] })), "http://www.santetest.com/dashboard/products/?category=barley");
  assert.equal(r.status, 200);
  assert.match(body, /<div class="pd md-plain phq pic-ps" data-md-page="products-pic" data-pic-state="ok">/);
  assert.match(body, /<section class="phq-card rank-hero pic-hero" data-pic="hero">[\s\S]*<img class="pic-hero-img" src="[^"]+" alt=""[\s\S]*<h1 class="pic-hero-h">Santé Barley<\/h1><p class="pic-hero-p">Plant-based nutrition/);
  assert.equal((body.match(/<h1/g) ?? []).length, 1);
  assert.ok(body.indexOf('data-pic="hero"') < body.indexOf('class="phq-cols'), "the hero sits above the menu and card");
  assert.match(body, /<nav class="sec-tabs" aria-label="Product Categories">/);
  assert.match(body, /<a class="sec-tab active" href="\/dashboard\/products\/category\/barley\/" aria-current="page" data-category="barley">[\s\S]*Santé Barley<\/span> <span class="sec-count tnum">2<\/span>/);
  assert.match(body, /<a class="sec-tab" href="\/dashboard\/products\/" data-category="all">/);
  assert.equal((body.match(/aria-current="page"/g) ?? []).length >= 1, true);
  assert.match(body, /<section class="phq-card phq-store"><div class="fn-head">[\s\S]*<div class="card-title">Products<\/div>/);
  assert.match(body, /<form class="ml-form" id="pic-form"[\s\S]*<div class="ml-tools">\s*<label class="ml-search">[\s\S]*placeholder="Search products\.\.\."[\s\S]*<div class="ml-sort">[\s\S]*name="sort" aria-label="Sort by"/);
  assert.match(body, /Products in Santé Barley \(2\)/);
  for (const label of ["Featured", "Product Name A to Z", "Product Name Z to A", "Recently Added"]) assert.ok(body.includes(`>${label}</option>`), label);
  assert.match(body, /data-product="canister"[\s\S]*Sample canister[\s\S]*200g · With Stevia[\s\S]*About canister[\s\S]*View Product Info/);
  assert.match(body, /href="\/dashboard\/products\/canister\/"/);
  assert.match(body, /data-badge="featured">Featured</);
  assert.deepEqual(f.calls.map((c) => c.path), ["member/me", "member/pack", "member/pic/catalog"]);
  assert.deepEqual(f.calls[2].body, { host: "demo.negosyotest.com", token: TOKEN, category: "barley" });
  assert.doesNotMatch(mainOf(body), NO_ORDERING);
  assert.doesNotMatch(body, /autofocus/);
});

test("hero: All gets the general Products hero; a banner with no image is a plain green hero with no image tag; a category with no banner uses its name", async () => {
  const all = await page(ok(CATALOG()));
  assert.match(all.body, /<h1 class="pic-hero-h">Product Information Center<\/h1><p class="pic-hero-p">Learn, understand and explore the complete range of Santé products\./);
  assert.doesNotMatch(all.body, /pic-hero-img|pic-hero-ov/);
  assert.match(all.body, /<a class="sec-tab active" href="\/dashboard\/products\/" aria-current="page" data-category="all">[\s\S]*All Products<\/span> <span class="sec-count tnum">3<\/span>/);
  const plain = await page(ok(CATALOG({ selected: "barley", banner: { title: "Santé Barley", description: "Line.", image: null, icon: "leaf" } })));
  assert.match(plain.body, /<h1 class="pic-hero-h">Santé Barley<\/h1><p class="pic-hero-p">Line\.<\/p>/);
  assert.doesNotMatch(plain.body, /pic-hero-img/);
  const foreign = await page(ok(CATALOG({ selected: "barley", banner: { title: "B", description: "", image: { url: "http://evil.test/x.png", alt: "" }, icon: "leaf" } })));
  assert.doesNotMatch(foreign.body, /pic-hero-img|evil\.test/);
  const none = await page(ok(CATALOG({ selected: "beauty", banner: null })), undefined, "beauty");
  assert.match(none.body, /<h1 class="pic-hero-h">Santé Beauty<\/h1>/);
  assert.doesNotMatch(none.body, /pic-hero-p/);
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
  assert.match(body, /<input id="pic-q" type="search" name="q" value="barley grass"/);
  assert.match(body, /Results for “barley grass” in Santé Barley \(1\)/);
  assert.match(body, /href="\/dashboard\/products\/category\/beauty\/\?q=barley\+grass&amp;sort=name_desc" data-category="beauty"/);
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
  assert.deepEqual(parseQuery(new URLSearchParams("category=barley&q=%20x%20&sort=bad")), { category: "barley", q: "x", sort: "featured", tab: "sante" });
  assert.equal(parseQuery(new URLSearchParams("category=Bad_Slug")), null);
  assert.equal(parseQuery(new URLSearchParams("category=x"), "barley")?.category, "barley"); // the path wins
});

test("the category hero's text container (title and description) is 40em wide at most", () => {
  const css = readFileSync(new URL("../public/assets/sante/css/pic-shell.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-ps \.pic-hero-tx \{[^}]*max-width: 40em;/);
  assert.doesNotMatch(css, /\.pic-hero-tx \{[^}]*max-width: 30em/);
});

test("Products cards: the photo fills the box (cover, no side bands) and a 1px line-token divider sits under it; the phone thumb keeps a full border", () => {
  const css = readFileSync(new URL("../public/assets/sante/css/pic-catalog.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-pimg img \{[^}]*object-fit: cover; object-position: center;/);
  assert.doesNotMatch(css, /\.pic-pimg img \{[^}]*object-fit: contain/);
  assert.match(css, /\.pic-pimg \{[^}]*border-radius: 10px 10px 0 0; border-bottom: 1px solid var\(--pic-line\);/);
  assert.match(css, /html\[data-theme="dark"\] \.pic-ps \{[^}]*--pic-line: #2C3A33/); // the line token has a dark value
  assert.match(css, /@media \(max-width: 479px\) \{[^]*?\.pic-pimg \{[^}]*border: 1px solid var\(--pic-line\); border-radius: 10px;/);
});

test("the product pages use the shared member page container: pic-base.css sets no container, bar or shell box of its own", () => {
  const base = readFileSync(new URL("../public/assets/sante/css/pic-base.css", import.meta.url), "utf8");
  const rules = base.replace(/\/\*[^]*?\*\//g, "");
  assert.doesNotMatch(rules, /\.e4|\.shell|\.pdn|1240px/);
  const bar = readFileSync(new URL("../public/assets/sante/css/pack-member-bar.css", import.meta.url), "utf8");
  assert.match(bar, /^\.e4 \.shell \{ max-width: min\(1600px, calc\(50vw \+ 620px\)\); padding: 24px 15px 40px; \}$/m); // the one container every page shares
  for (const f of ["pic-detail.css", "pic-catalog.css", "pic-shell.css"]) assert.doesNotMatch(readFileSync(new URL(`../public/assets/sante/css/${f}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, ""), /\.(?:shell|pdn-inner)\b/, f);
});

test("no page root is capped narrower than the shared container: .mh (Home, Help Center) has no max-width", () => {
  const css = readFileSync(new URL("../public/assets/sante/css/pack-member-home.css", import.meta.url), "utf8");
  assert.match(css, /^\.mh \{ position: relative; max-width: none; margin: 0 auto; \}/m);
  assert.doesNotMatch(css.replace(/\/\*[^]*?\*\//g, ""), /^\.mh \{[^}]*max-width: 1200px/m);
});

/* ---- PIC display groups (API contract v1, ClickUp z8uq9mqc4d): fixtures only, the backend branch does not exist yet ---- */
const GROUP_CARD = (over: Record<string, unknown> = {}) => PROD("sante-barley-canister-200g-with-stevia", {
  name: "Santé Barley Canisters", variant_label: "", packaging: "", short_description: "Two packs, two sweeteners.",
  group: { slug: "barley-canisters", title: "Santé Barley Canisters", cue: "2 packs · 2 sweeteners", count: 4 }, ...over,
});

test("grouped card: the group's title, the representative photo, the option cue, a link to the representative variant; the count is the number of cards", async () => {
  const sach = PROD("sachets-10", { name: "Santé Barley Powder Sachets", variant_label: "", packaging: "", group: { slug: "barley-sachets", title: "Santé Barley Powder Sachets", cue: "2 packs", count: 2 } });
  const caps = PROD("capsules-60", { name: "Santé Barley Capsules" }); // ungrouped: today's card
  const { body } = await page(ok(CATALOG({ selected: "barley", total: 3, products: [sach, GROUP_CARD(), caps] })));
  assert.match(body, /Products in Santé Barley \(3\)/);
  assert.equal((body.match(/class="pic-pcard pic-card"/g) ?? []).length, 3);
  assert.match(body, /<a class="pic-pcard pic-card" href="\/dashboard\/products\/sante-barley-canister-200g-with-stevia\/" data-product="sante-barley-canister-200g-with-stevia" data-group="barley-canisters">/);
  assert.match(body, /<h3 class="pic-pname">Santé Barley Canisters<\/h3>\s*<span class="pic-pvar pic-pcue" data-pic-cue>2 packs · 2 sweeteners<\/span>/);
  assert.match(body, /<span class="pic-pvar pic-pcue" data-pic-cue>2 packs<\/span>/);
  assert.ok(body.includes(`src="${BLOB}" alt="Photo of sante-barley-canister-200g-with-stevia"`));
  assert.match(body, /Two packs, two sweeteners\./);
  const card = body.slice(body.indexOf('data-group="barley-canisters"'), body.indexOf("</li>", body.indexOf('data-group="barley-canisters"')));
  assert.doesNotMatch(card, /class="pic-pvar">/); // a grouped card does not name one pack
});

test("a grouped card without a cue shows no cue line; a malformed group is an ungrouped card", async () => {
  const bare = GROUP_CARD({ group: { slug: "g", title: "G", cue: "", count: 1 } });
  const bad = PROD("odd", { group: { slug: "", title: "" } });
  const { body } = await page(ok(CATALOG({ total: 2, products: [bare, bad] })));
  assert.doesNotMatch(body, /data-pic-cue/);
  assert.equal((body.match(/data-group=/g) ?? []).length, 1);
  assert.match(body, /<span class="pic-pvar">200g · With Stevia<\/span>/); // the malformed group's card is drawn as before
});

test("ungrouped products are unchanged: with group absent or null the markup is identical", async () => {
  const plain = CATALOG();
  const withNull = CATALOG({ products: plain.products.map((p) => ({ ...p, group: null })) });
  const a = await page(ok(plain));
  const b = await page(ok(withNull));
  assert.equal(a.body, b.body);
  assert.doesNotMatch(a.body, /data-group|data-pic-cue/);
  assert.match(a.body, /<span class="pic-pvar">200g · With Stevia<\/span>/);
});

test("group text on a card is escaped", async () => {
  const { body } = await page(ok(CATALOG({ total: 1, products: [GROUP_CARD({ name: "<i>T</i>", group: { slug: "g", title: "<i>T</i>", cue: "<b>2 packs</b>", count: 2 } })] })));
  assert.doesNotMatch(body, /<i>T|<b>2 packs/);
  assert.match(body, /&lt;b&gt;2 packs&lt;\/b&gt;/);
});
