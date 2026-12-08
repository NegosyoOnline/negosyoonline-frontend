/* The Product Information Center detail pages (ClickUp z8uq9mq1uk, PIC FE-2): the product page, tab hiding and deep link, the official order
   button (enabled and disabled), the Distributor's Corner (hidden for members, 403 handled), the health topic (404) and the sample badge.
   The Django answers are faked with the contract's shapes ("PIC member read API" sections 2 to 5). Sample text carries no health claims. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { picDetailPage, picFilePage, picModulePage, picResearchPage, picTopicPage } from "../src/lib/pic-detail-flow.ts";
import { SITE } from "./site.ts";
import { resolve, variantPlan } from "../src/lib/pic-variants.ts";
import { productDetail } from "../src/lib/pic-detail-api.ts";
import { embedUrl, orderUrl, orderVideos, REF_SETTINGS_PATH, videoBlock } from "../src/views/sante/pic-detail.ts";
import nextConfig from "../next.config.ts";
import { createRequire } from "node:module";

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
function dashOf(f: ReturnType<typeof fake>, url = "http://www.santetest.com/dashboard/products/sample-canister/"): Dash {
  const request = new Request(url);
  return {
    site: SITE, now: new Date("2026-12-04T00:00:00Z"), appUrl: { ios: "", android: "", fallback: "" },
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code = "x"): Reply => ({ status, body: { error: { code, message: "x" } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const base = () => ({ "member/me": [ME], "member/pack": [FREE] });
const BLOB = "https://abc123.public.blob.vercel-storage.com/pic/a.png";
const BLOB2 = "https://abc123.public.blob.vercel-storage.com/pic/b.png";
const P = "member/pic/products/sample-canister";
const mainOf = (body: string): string => body.slice(body.indexOf('<main class="main">'), body.indexOf("</main>"));
const NO_RETAIL = /add to cart|add-to-cart|checkout|<form|basket|₱|PHP|\bprice\b|quantity|in stock/i;
const attr = (body: string, id: string, name: string): string | undefined => new RegExp(`id="${id}"[^>]*? ${name}="([^"]*)"`).exec(body)?.[1];
const panelHidden = (body: string, tab: string): boolean => new RegExp(`data-pic-panel="${tab}" hidden`).test(body);
const tabIds = (body: string): string[] => [...body.matchAll(/role="tab" id="pic-tab-([a-z]+)"/g)].map((m) => m[1]);

const TOPICS = ["a", "b", "c", "d", "e", "f", "g"].map((s) => ({ slug: `topic-${s}`, name: `Sample Topic ${s.toUpperCase()}`, icon: "leaf", summary: `Sample summary ${s}`, reviewed: false }));
const ML = (id: string, asset_type: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, asset_type, category: "product", category_label: "Product media", product_category: "sample-line", product_category_label: "Sample Line", crop_ratio: "", caption: "", file_url: "", thumb_url: "", poster_url: "",
  width: 0, height: 0, file_size: 0, duration_seconds: 0, published_at: null, is_new: false, embed_url: "", ...extra,
});
const PRODUCT = (over: Record<string, unknown> = {}) => ({
  slug: "sample-canister", name: "Sample Canister <b>", variant_label: "With Sample Sweetener", packaging: "200g Canister", tagline: "A sample tagline.", short_description: "A sample description.", is_sample: false,
  category: { slug: "sample-line", name: "Sample Line" },
  breadcrumbs: [{ label: "Products", href_slug: "" }, { label: "Sample Line", href_slug: "sample-line" }, { label: "Sample Canister", href_slug: "sample-canister" }],
  gallery: [{ url: BLOB, alt: "Front", kind: "packaging" }, { url: BLOB2, alt: "Label", kind: "label" }],
  highlights: ["Sample highlight one", "Sample highlight two"],
  advantages: ["Sample advantage one", "Sample advantage two"],
  quick_facts: [{ label: "Category", value: "Sample Line", icon: "calendar" }, { label: "Packaging", value: "200g Canister", icon: "layers" }],
  order: { url: "https://partner.mysante.com/p/storefront-sphn01005?country=PH", enabled: true, note: "Orders are processed through the official Santé website." },
  about: { blocks: [{ type: "p", text: "Sample about text." }], image: null },
  health: { intro: "", topics: TOPICS },
  ingredients: null, usage: null, quality: null, research: null, faqs: [], distributor: null, downloads: [], related: [], store_articles: [],
  media_library: [ML("p1", "image", "Front", { file_url: BLOB, thumb_url: BLOB, caption: "Front photo caption", is_new: true }), ML("p2", "image", "Label", { file_url: BLOB2, thumb_url: BLOB2 })],
  ...over,
});

test("the product page: breadcrumbs, hero, gallery, highlights, Product at a Glance, About; owner text is escaped; no price, basket or form", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const r = await picDetailPage(dashOf(f), "sample-canister");
  assert.equal(r.status, 200);
  const body = await r.text();
  const main = mainOf(body);
  assert.match(main, /<nav class="pic-crumbs" aria-label="Breadcrumb">/);
  assert.match(main, /<a href="\/dashboard\/products\/">Products<\/a>/);
  assert.match(main, /<a href="\/dashboard\/products\/category\/sample-line\/">Sample Line<\/a>/);
  assert.match(main, /<span aria-current="page">Sample Canister &lt;b&gt;<\/span>/); // escaped
  assert.doesNotMatch(main, /Sample Canister <b>/);
  assert.match(main, /<h1 id="pic-title">Sample Canister &lt;b&gt;<\/h1>/);
  assert.match(main, /With Sample Sweetener · 200g Canister/);
  assert.match(main, /data-pic-gallery/);
  assert.equal([...main.matchAll(/class="pic-thumb"/g)].length, 2);
  assert.match(main, /aria-label="Show photo 1 of 2" aria-pressed="true"/);
  assert.equal([...main.matchAll(/class="pic-tick"/g)].length, 4); // the hero list (highlights) and the Overview "Why it stands out" block (advantages)
  assert.match(main, /Product at a Glance/);
  assert.match(main, /<span>Packaging:<\/span><\/dt><dd>200g Canister<\/dd>/);
  assert.match(main, /About the Product/);
  assert.match(main, /Sample about text\./);
  assert.doesNotMatch(main.slice(0, main.indexOf('data-pic-panel="media"')), NO_RETAIL); // (the Media Library's own search form is the one form, by design)
  assert.ok(f.calls.every((c) => c.path.startsWith("member/")));
  assert.deepEqual(f.calls.find((c) => c.path === P)?.body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.match(body, /href="\/assets\/sante\/css\/pic-detail\.css\?v=[0-9a-f]{8}"/);
  assert.match(body, /src="\/assets\/sante\/js\/pic-detail\.js\?v=[0-9a-f]{8}"/);
  assert.match(body, /<a [^>]*href="\/dashboard\/products\/"[^>]*aria-current="page"/); // Products stays the active menu item on a product page
});

test("a photo that is not from the media store is not printed; no photos shows the placeholder, not an empty box", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ gallery: [{ url: "https://evil.example.test/x.png", alt: "x", kind: "" }] }))] });
  const body = mainOf(await (await picDetailPage(dashOf(f), "sample-canister")).text());
  assert.doesNotMatch(body, /evil\.example/);
  assert.match(body, /Photo coming soon/);
});

test("tabs: only those with content are drawn (Overview always); empty ones leave no tab and no panel", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ faqs: [{ q: "Sample question?", a_blocks: [{ type: "p", text: "Sample answer." }], category: "General" }] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.deepEqual(tabIds(body), ["overview", "media", "faqs"]); // Media Library is always there
  assert.doesNotMatch(body, /pic-tab-ingredients|pic-panel-usage|pic-panel-research|pic-tab-benefits|pic-tab-quality|pic-tab-distributor/);
  assert.match(body, /<summary>Sample question\?<\/summary>/);
});

test("a sparse product: only Overview, and no empty section cards (no health, research, related, articles)", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ health: null, about: null, quick_facts: [], highlights: [], gallery: [] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.deepEqual(tabIds(body), ["overview", "media"]);
  assert.doesNotMatch(body, /Product at a Glance|About the Product|Health &amp; Wellness|Related Products|Articles from your store|Science &amp; Research Highlights/);
});

test("deep link: ?tab=media opens that panel; back to Overview hides it; a hidden or unknown tab falls back to Overview", async () => {
  const mk = async (query: string) => {
    const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
    return (await picDetailPage(dashOf(f, `http://www.santetest.com/dashboard/products/sample-canister/${query}`), "sample-canister")).text();
  };
  const deep = await mk("?tab=media");
  assert.equal(panelHidden(deep, "media"), false);
  assert.equal(panelHidden(deep, "overview"), true);
  assert.equal(attr(deep, "pic-tab-media", "aria-selected"), "true");
  assert.equal(attr(deep, "pic-tab-overview", "aria-selected"), "false");
  assert.equal(attr(deep, "pic-tab-media", "tabindex"), "0");
  assert.equal(attr(deep, "pic-tab-overview", "tabindex"), "-1");
  for (const q of ["", "?tab=overview", "?tab=nonsense", "?tab=__proto__", "?tab=benefits", "?tab=quality", "?tab=distributor"]) {
    const b = await mk(q);
    assert.equal(panelHidden(b, "overview"), false, q);
    assert.equal(panelHidden(b, "media"), true, q);
  }
  // ARIA wiring: every tab controls a panel that is labelled by it
  assert.match(deep, /role="tablist" aria-orientation="vertical" aria-label="Product information"/);
  assert.match(deep, /id="pic-tab-media"[^>]*aria-controls="pic-panel-media"/);
  assert.match(deep, /role="tabpanel" id="pic-panel-media" aria-labelledby="pic-tab-media"/);
  // without script the tab is a link to ?tab=
  assert.match(deep, /href="\?tab=media"/);
});

test("menu set: Overview, Nutrition Facts, How to Use, Science & Research, Media Library, FAQs; removed tabs gone; ?tab=nutrition is an alias", async () => {
  const full = PRODUCT({
    ingredients: { cards: [{ name: "Sample", role: "", short: "", detail: [], precautions: "", image: null }], full_list: "", nutrition: null, dietary: [] },
    usage: { steps: [{ title: "Step", text: "Do it.", video: null }], recommended: "", storage: "", precautions: [] },
    research: { summary: "Sample.", count: 0, publications: [] }, distributor: { tiles: ["qa"] },
    quality: { blocks: [{ type: "p", text: "Sample quality." }], certifications: [] },
    faqs: [{ q: "Q?", a_blocks: [{ type: "p", text: "A." }], category: "" }],
  });
  const mk = async (q: string) => (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(full)] }), `http://www.santetest.com/dashboard/products/sample-canister/${q}`), "sample-canister")).text();
  const body = await mk("");
  assert.deepEqual(tabIds(body), ["overview", "ingredients", "usage", "research", "media", "faqs"]);
  assert.match(body, /id="pic-tab-ingredients"[^>]*><span class="pic-vlbl">Nutrition Facts</);
  assert.match(body, /<span class="pic-vlbl">Media Library</);
  assert.doesNotMatch(body, /Ingredients &amp; Nutrition|pic-panel-benefits|pic-panel-quality|pic-panel-distributor|pic-tab-quality/);
  assert.doesNotMatch(body, /Distributor(&#x27;|')s Corner|pic-tile|distributor\//); // the Overview preview is gone
  for (const q of ["?tab=benefits", "?tab=quality", "?tab=distributor"]) assert.equal(panelHidden(await mk(q), "overview"), false, q);
  const alias = await mk("?tab=nutrition");
  assert.equal(panelHidden(alias, "ingredients"), false);
  assert.equal(panelHidden(alias, "overview"), true);
});

test("Health & Wellness: Overview lists ALL topics; Learn More opens the popup (a link with data-pic-topic, a dialog), the link still works without script", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  const overview = body.slice(body.indexOf('data-pic-panel="overview"'));
  assert.equal([...overview.matchAll(/class="pic-topic"/g)].length, 7);
  assert.doesNotMatch(body, /View All Health Topics|tab=benefits/);
  assert.match(overview, /href="\/dashboard\/products\/sample-canister\/wellness\/topic-a\/" data-pic-topic="topic-a"/);
  assert.match(body, /<dialog class="pic-dialog pic-topic-dialog" data-pic-topic-dialog aria-labelledby="pic-topic-dlg-h" tabindex="-1" autofocus>[\s\S]*data-pic-topic-close[\s\S]*data-pic-topic-body/);
  assert.match(overview, /Explore the nutritional properties of this product/); // the default supporting text
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.match(js, /showModal\(\)/);
  assert.match(js, /\[data-md-page='pic-topic'\] section\.pic-card/); // the popup shows the topic page's own sections
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-topic-dialog \{[^}]*width: min\(1100px, calc\(100vw - 32px\)\);[^}]*max-height: 80dvh;[^}]*overflow: clip;/); // landscape, 80% high, the box itself never scrolls
  assert.match(css, /\.pic-dialog-hd \{[^}]*border-radius: 13px 13px 0 0; background: var\(--sante-green-dark,#03572d\); color: #fff;/); // dark green header on every product-page dialog
  assert.match(css, /\.pic-x \{[^}]*color: #fff;/);
  assert.match(css, /\.pic-topic-dlg-body \.pic-res \{[^}]*border: 0; border-bottom: 1px solid var\(--pic-line\);[^}]*background: none; box-shadow: none;/); // references: no card, a thin divider
  assert.match(js, /tdlg\.showModal\(\); tdlg\.focus\(\);/); // the dialog takes focus, not the X
  assert.match(css, /\.pic-topic-dlg-body section\.pic-card \{[^}]*padding: 0; border: 0;[^}]*background: none; box-shadow: none;/); // no card around each section
  const none = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ health: null }))] })), "sample-canister")).text();
  assert.doesNotMatch(none, /pic-topic-dialog/);
});

test("Overview rework: no Distributor's Corner tiles even for a distributor; \"Why it stands out\" lists the product's advantages (not its highlights); a 16:9 picture that is not the hero's first photo; each hidden when empty", async () => {
  const mk = async (over: Record<string, unknown>) => {
    const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ distributor: { tiles: ["qa", "claims"] }, ...over }))] })), "sample-canister")).text();
    return b.slice(b.indexOf('data-pic-panel="overview"'), b.indexOf('data-pic-panel="ingredients"') > 0 ? b.indexOf('data-pic-panel="ingredients"') : b.indexOf('data-pic-panel="media"'));
  };
  const ov = await mk({});
  assert.doesNotMatch(ov, /pic-tile|pic-corner|distributor\//);
  assert.match(ov, /<h2 id="pic-adv-h">Why it stands out<\/h2>/);
  assert.equal([...ov.slice(ov.indexOf("pic-adv-list")).matchAll(/class="pic-tick"/g)].length >= 2, true);
  assert.match(ov, new RegExp(`<figure class="pic-ovimg"><img src="${BLOB2.replace(/[.]/g, "\\.")}"`)); // the second gallery photo; the first is the hero's
  assert.doesNotMatch(ov, new RegExp(`class="pic-ovimg"><img src="${BLOB.replace(/[.]/g, "\\.")}"`));
  const lifestyle = await mk({ gallery: [{ url: BLOB, alt: "A", kind: "packaging" }, { url: BLOB2, alt: "B", kind: "label" }, { url: "https://abc123.public.blob.vercel-storage.com/pic/c.png", alt: "C", kind: "lifestyle" }] });
  assert.match(lifestyle, /class="pic-ovimg"><img src="https:\/\/abc123\.public\.blob\.vercel-storage\.com\/pic\/c\.png"/);
  const one = await mk({ gallery: [{ url: BLOB, alt: "A", kind: "packaging" }], about: null });
  assert.doesNotMatch(one, /pic-ovimg/);
  assert.match(ov, /Sample advantage one/);
  assert.doesNotMatch(ov, /Sample highlight/); // highlights no longer drive the block (PRODUCT-ADVANTAGES-FIELD)
  const none = await mk({ advantages: [] });
  assert.doesNotMatch(none, /Why it stands out|pic-adv/);
  const absent = await mk({ advantages: undefined, highlights: ["Only a highlight"] });
  assert.doesNotMatch(absent, /Why it stands out|pic-adv|Only a highlight/);
});

test("Media Library (round 5): the Partnership Media Library itself over this product's media: form, search, Type / Category / Product category / Sort dropdowns and Search button, cards with NEW badge, Copy caption and Download, popup; empty says so", async () => {
  const BUNNY = "https://iframe.mediadelivery.net/embed/12345/abcdef-100";
  const lib = [...PRODUCT().media_library, ML("v3", "video", "Sample clip", { embed_url: BUNNY, caption: "Video caption" })];
  const open = async (over: Record<string, unknown>, q = "") => {
    const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT(over))] }), `http://www.santetest.com/dashboard/products/sample-canister/?tab=media${q}`), "sample-canister")).text();
    return b.slice(b.indexOf('data-pic-panel="media"'));
  };
  const panel = await open({ media_library: lib });
  assert.match(panel, /<section class="pic-card pic-mlib pic-headed" aria-labelledby="pic-media-h"><div class="pic-chead">[\s\S]*<h2 class="card-title" id="pic-media-h">Media Library<\/h2><p class="card-sub">Photos and videos you can share\.<\/p>/);
  assert.match(panel, /<div class="ml-page" data-ml-page>\s*<form class="ml-form" method="get" action="\/dashboard\/products\/sample-canister\/" data-ml-form>\s*<input type="hidden" name="tab" value="media">/);
  assert.match(panel, /<input type="search" name="search"[^>]*placeholder="Search materials/);
  for (const n of ["type", "category", "product_category", "sort"]) assert.match(panel, new RegExp(`<select name="${n}"[^>]*data-pk-select`), n); // the same house dropdowns as the Partnership page
  assert.match(panel, /ml-search-go">Search<\/button>/);
  assert.equal([...panel.matchAll(/<article class="ml-card"/g)].length, 3);
  assert.match(panel, /<span class="ml-new">New<\/span>/); // the NEW badge
  assert.equal([...panel.matchAll(/data-ml-copy/g)].length, 2); // Copy caption only where the product media has a caption
  assert.match(panel, /data-kind="video" data-file="" data-embed="https:\/\/iframe\.mediadelivery\.net\/embed\/12345\/abcdef-100"/);
  assert.match(panel, /class="ml-act ml-act-go" href="[^"]*pic\/a\.png\?download=1"[^>]*download/);
  assert.match(panel, /data-ml-dialog/);
  assert.doesNotMatch(panel, /<iframe|autoplay|No media yet/);
  // filters work from the address: type, search, sort
  const videos = await open({ media_library: lib }, "&type=video");
  assert.equal([...videos.matchAll(/<article class="ml-card"/g)].length, 1);
  const found = await open({ media_library: lib }, "&search=lab");
  assert.equal([...found.matchAll(/<article class="ml-card"/g)].length, 1);
  assert.match(found, /<a href="\/dashboard\/products\/sample-canister\/\?tab=media">Clear filters<\/a>|ml-card/);
  const none = await open({ media_library: lib }, "&search=zzz");
  assert.match(none, /No media matches these filters\./);
  assert.match(none, /Clear filters/);
  const oldest = await open({ media_library: lib }, "&sort=oldest");
  assert.ok(oldest.indexOf("Sample clip") < oldest.indexOf("Front"));
  const empty = await open({ media_library: [] });
  assert.match(empty, /No media yet\./);
  assert.doesNotMatch(empty, /ml-page/);
  const got = await productDetail({ host: "demo.negosyotest.com", token: TOKEN, slug: "sample-canister" }, { env, fetchImpl: fake({ [P]: [ok(PRODUCT())] }).fetchImpl, log: () => {} });
  assert.equal(got.state, "ok");
  if (got.state === "ok") assert.deepEqual(got.product.media_library.map((i) => [i.asset_type, i.caption, i.is_new]), [["image", "Front photo caption", true], ["image", "", false]]);
});

test("Media Library (round 5): 'Load 12 more' pages the same way as the Partnership tab, with the in-place fragment answer on the product address", async () => {
  const many = Array.from({ length: 30 }, (_, i) => ML(`p${i}`, "image", `Photo ${i}`, { file_url: BLOB, thumb_url: BLOB }));
  const page = async (q: string) => (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ media_library: many }))] }), `http://www.santetest.com/dashboard/products/sample-canister/?${q}`), "sample-canister")).text();
  const first = await page("tab=media");
  const panel = first.slice(first.indexOf('data-pic-panel="media"'));
  assert.equal([...panel.matchAll(/<article class="ml-card"/g)].length, 12);
  assert.match(panel, /<a class="tr-btn tr-btn-go ml-btn ml-btn-go ml-more" href="\/dashboard\/products\/sample-canister\/\?tab=media&amp;shown=24" data-ml-more data-next="12">Load 12 more<\/a>/);
  const shown = await page("tab=media&shown=24");
  assert.equal([...shown.slice(shown.indexOf('data-pic-panel="media"')).matchAll(/<article class="ml-card"/g)].length, 24);
  const frag = await page("tab=media&fragment=1&offset=24");
  assert.match(frag, /^<div data-ml-frag data-shown="30" data-count="30"/);
  assert.equal([...frag.matchAll(/<article class="ml-card"/g)].length, 6);
  assert.doesNotMatch(frag, /data-ml-more/); // the last page has no next link
  const mid = await page("tab=media&fragment=1&offset=12");
  assert.match(mid, /data-ml-more data-next="24"/);
  assert.doesNotMatch(mid, /<html|<form/);
});

test("Media Library assets: the Partnership stylesheet and scripts, the house dropdown script and the filter are loaded on the product page", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  for (const a of ["css/pack-select.css", "css/pack-media.css", "js/pack-select.js", "js/pack-media.js", "js/pic-detail.js"]) assert.match(body, new RegExp(a.replace(/[./]/g, "\\$&")), a);
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /data-pic-mlib/); // the product page uses the Partnership Media Library form, not a script filter of its own
  assert.match(js, /window\.NOMediaInit\(\)/); // a variant swap re-arms the popup
});

test("the official order button: enabled opens the official site safely in a new tab", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const body = mainOf(await (await picDetailPage(dashOf(f), "sample-canister")).text());
  assert.match(body, /<a class="pic-order" href="https:\/\/partner\.mysante\.com\/p\/storefront-sphn01005\?country=PH" target="_blank" rel="noopener noreferrer">Order on Santé Official Website/);
  assert.match(body, /Orders are processed through the official Santé website\./);
  assert.doesNotMatch(body, /disabled/);
});

test("the official order button: disabled (no allowed address) is a disabled button with the contract's note and no link", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ order: { url: null, enabled: false, note: "Ordering link coming soon. Orders are processed through the official Santé website." } }))] });
  const body = mainOf(await (await picDetailPage(dashOf(f), "sample-canister")).text());
  assert.match(body, /<button type="button" class="pic-order" disabled aria-disabled="true">Order on Santé Official Website/);
  assert.match(body, /<p class="pic-order-note">Ordering link coming soon\. Orders are processed through the official Santé website\.<\/p>/);
  assert.doesNotMatch(body, /class="pic-order" href/);
});

test("the official order button: an enabled answer with an unsafe address (not https) is shown disabled, never as a link", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ order: { url: "javascript:alert(1)", enabled: true, note: "" } }))] });
  const body = mainOf(await (await picDetailPage(dashOf(f), "sample-canister")).text());
  assert.match(body, /<button type="button" class="pic-order" disabled/);
  assert.doesNotMatch(body, /javascript:/);
  assert.match(body, /Ordering link coming soon/);
});

test("the order address is accepted only on https partner.mysante.com without userinfo, port or cart=, and with at most one valid ref=; anything else is the disabled state", async () => {
  for (const bad of ["http://partner.mysante.com/x", "https://partner.mysante.com.evil.test/x", "https://evil.test/?u=partner.mysante.com", "https://user@partner.mysante.com/x", "https://partner.mysante.com:8443/x", "https://partner.mysante.com/x?ref=abc&ref=def", "https://partner.mysante.com/x?ref=", "https://partner.mysante.com/x?ref", "https://partner.mysante.com/x?ref=a%20b", "https://partner.mysante.com/x?ref=a.b", "https://partner.mysante.com/x?ref=" + "a".repeat(65), "https://partner.mysante.com/x?REF=abc", "https://partner.mysante.com/x?Ref=abc", "https://partner.mysante.com/x?cart=1", "https://partner.mysante.com/x?cart=basic", "https://partner.mysante.com/x?cart=Premium", "https://partner.mysante.com/x?cart=premium2", "https://partner.mysante.com/x?cart", "https://partner.mysante.com/x?cart=premium&cart=basic", "https://partner.mysante.com/x?ref=abc&CART=1", "https://www.mysante.com/x"]) {
    const body = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ order: { url: bad, enabled: true, note: "" } }))] })), "sample-canister")).text());
    assert.match(body, /<button type="button" class="pic-order" disabled/, bad);
    assert.doesNotMatch(body, /class="pic-order" href/, bad);
    assert.match(body, /Ordering link coming soon/, bad);
  }
});

test("the official order button: the member's own ref (as the backend adds it) and no ref both keep the button enabled", async () => {
  for (const url of ["https://partner.mysante.com/p/storefront-sphb01001?country=PH&ref=ABC123", "https://partner.mysante.com/p/storefront-sphb01001?ref=a_b-c=&country=PH", "https://partner.mysante.com/p/storefront-sphb01001?country=PH&ref=AB%3DC", "https://partner.mysante.com/p/storefront-sphb01001?country=PH&ref=AB=C", "https://partner.mysante.com/p/storefront-sphb01001?country=PH&ref=AB%3dC", "https://partner.mysante.com/p/storefront-sphb01001?ref=" + "a".repeat(64) + "&country=PH", "https://partner.mysante.com/p/storefront-sphb01001?country=PH"]) {
    const body = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ order: { url, enabled: true, note: "" } }))] })), "sample-canister")).text());
    assert.match(body, /<a class="pic-order" href="https:\/\/partner\.mysante\.com\/p\/storefront-sphb01001\?/, url);
    assert.doesNotMatch(body, /disabled/, url);
  }
  const withRef = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ order: { url: "https://partner.mysante.com/p/storefront-sphb01001?country=PH&ref=ABC123", enabled: true, note: "" } }))] })), "sample-canister")).text());
  assert.match(withRef, /href="[^"]*ref=ABC123[^"]*"/);
  assert.match(withRef, /href="[^"]*country=PH[^"]*"/);
});

test("the order address built from the SKU keeps the button enabled: ref, country and cart=premium, in that order", async () => {
  const url = "https://partner.mysante.com/p/storefront-sphv01023?ref=MjE5Njc0&country=PH&cart=premium";
  assert.equal(orderUrl(url), url);
  assert.equal(orderUrl("https://partner.mysante.com/p/storefront-sphv01023?country=PH&cart=premium"), "https://partner.mysante.com/p/storefront-sphv01023?country=PH&cart=premium");
  const body = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ order: { url, enabled: true, note: "", ref_applied: true } }))] })), "sample-canister")).text());
  assert.match(body, /<a class="pic-order" href="https:\/\/partner\.mysante\.com\/p\/storefront-sphv01023\?ref=MjE5Njc0&amp;country=PH&amp;cart=premium"/);
});

test("the sample badge shows only for a development sample", async () => {
  const on = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ is_sample: true }))] })), "sample-canister")).text());
  assert.match(on, /<p class="pic-badge pic-badge-sample pic-sample" data-pic-sample>Development sample: not verified<\/p>/);
  const off = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT())] })), "sample-canister")).text());
  assert.doesNotMatch(off, /Development sample/);
});

test("Download Resources: the button and dialog exist only when there are downloads", async () => {
  const none = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT())] })), "sample-canister")).text();
  assert.doesNotMatch(none, /Download Resources|data-pic-dialog/);
  const some = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ downloads: [{ title: "Sample sheet", type: "PDF", size_bytes: 2048, url: "https://abc123.public.blob.vercel-storage.com/pic/s.pdf" }, { title: "Bad", type: "PDF", size_bytes: 1, url: "javascript:1" }] }))] })), "sample-canister")).text();
  assert.match(some, /data-pic-dl aria-haspopup="dialog"/);
  assert.match(some, /<dialog class="pic-dialog" data-pic-dialog aria-labelledby="pic-dl-h" tabindex="-1" autofocus>/);
  assert.match(some, /Sample sheet/);
  assert.match(some, /PDF · 2 KB/);
  assert.doesNotMatch(some, /javascript:/);
});

test("Distributor's Corner is hidden from a member (the answer has none): no tab, no panel, no tiles, no preview", async () => {
  const body = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ distributor: null }))] })), "sample-canister")).text();
  assert.doesNotMatch(body, /Distributor(&#x27;|')s Corner|pic-tab-distributor|pic-tile|distributor\//);
  // an answer with empty or unknown tiles is the same as none
  const b2 = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ distributor: { tiles: ["nonsense"] } }))] })), "sample-canister")).text();
  assert.doesNotMatch(b2, /pic-tab-distributor|pic-tile/);
});

test("Science & Research and Related Products and store articles appear in Overview only when present; the research tab marks the evidence scope", async () => {
  const research = { summary: "Sample summary of records.", count: 12, publications: [{ id: "r1", title: "Sample study", year: "2020", authors: "A. Author", journal: "Sample Journal", study_type: "RCT", scope: "ingredient", subject: "an ingredient", topics: ["Sample Topic A"], summary: "Sample plain summary", findings: "Sample findings", limitations: "Sample limits", links: { doi: "10.1000/sample", pubmed: "123456", url: "javascript:1", document: "" } }] };
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ research, related: [{ slug: "sample-10s", name: "Sample 10's", variant_label: "With Sample", packaging: "10 sachets", image: null }], store_articles: [{ id: "part_1", title: "Store piece", summary: "", cover_url: "" }] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.doesNotMatch(body.slice(0, body.indexOf('data-pic-panel="ingredients"') > 0 ? body.indexOf('data-pic-panel="ingredients"') : body.indexOf('data-pic-panel="research"')), /Science &amp; Research Highlights/); // replaced in the Overview by "Why it stands out"
  assert.match(body, /12 reviewed references/);
  assert.match(body, /href="\/dashboard\/products\/sample-10s\/"/);
  assert.match(body, /Articles from your store/);
  assert.match(body, /href="\/dashboard\/products\/part_1\/"/);
  assert.match(body, /Studied on: ingredient/);
  assert.match(body, /href="https:\/\/doi\.org\/10\.1000\/sample"/);
  assert.match(body, /href="https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/123456\/"/);
  assert.doesNotMatch(body, /javascript:/);
  assert.match(body, /View all 12 references/);
});

test("the page is the neutral 404 for a missing slug, a bad slug, and the API's 404; a dead session signs out; a failed read says try again", async () => {
  assert.equal((await picDetailPage(dashOf(fake({})), "../x")).status, 404);
  assert.equal((await picDetailPage(dashOf(fake({ ...base(), [P]: [err(404, "not_found")] })), "sample-canister")).status, 404);
  const gone = await picDetailPage(dashOf(fake({ ...base(), [P]: [err(401, "member_session_invalid")] })), "sample-canister");
  assert.ok(gone.status >= 300 && gone.status < 400);
  assert.equal(new URL(gone.headers.get("location") ?? "", "http://www.santetest.com").pathname, "/");
  const failed = await picDetailPage(dashOf(fake({ ...base(), [P]: [{ status: 500, body: {} }] })), "sample-canister");
  assert.equal(failed.status, 503);
});

const TOPIC = (over: Record<string, unknown> = {}) => ({
  product: { slug: "sample-canister", name: "Sample Canister", category: { slug: "sample-line", name: "Sample Line" } }, topic: { slug: "topic-a", name: "Sample Topic A", icon: "leaf" },
  intro: "Sample intro.", why_it_matters: "Sample why.", nutrients: [{ name: "Sample nutrient", note: "Sample note" }],
  research_says: [{ text: "Sample research text.", scope: "ingredient" }],
  evidence: { types: ["Laboratory"], limitations: "Sample limitations.", establishes_product_benefit: false },
  practical: [{ type: "p", text: "Sample practical." }], talking_guide: null, precautions: ["Sample precaution"], claims_to_avoid: null,
  references: [], related_topics: [{ slug: "topic-b", name: "Sample Topic B", icon: "drop" }], ...over,
});

test("the health topic page: sections as present, breadcrumbs through the product, evidence scope and limits; distributor-only parts hidden from a member", async () => {
  const f = fake({ ...base(), [`${P}/topics/topic-a`]: [ok(TOPIC())] });
  const r = await picTopicPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/wellness/topic-a/"), "sample-canister", "topic-a");
  assert.equal(r.status, 200);
  const body = mainOf(await r.text());
  assert.match(body, /<a href="\/dashboard\/products\/category\/sample-line\/">Sample Line<\/a>/);
  assert.match(body, /<a href="\/dashboard\/products\/sample-canister\/">Sample Canister<\/a>/);
  assert.match(body, /<span aria-current="page">Sample Topic A<\/span>/);
  for (const h of ["Introduction", "Why it matters", "Relevant nutrients and ingredients", "What the research says", "Evidence and limitations", "Practical wellness education", "Important precautions", "Related topics"]) assert.match(body, new RegExp(`>${h}<`), h);
  assert.match(body, /does not establish a benefit of the finished product/);
  assert.match(body, /About a specific ingredient/);
  assert.doesNotMatch(body, /talking guide|Claims to avoid|Scientific references|Copy Response/i);
  assert.doesNotMatch(body, NO_RETAIL);
});

test("the health topic page: a distributor sees the talking guide with Copy Response, and the claims to avoid are never shown", async () => {
  const f = fake({ ...base(), [`${P}/topics/topic-a`]: [ok(TOPIC({ talking_guide: [{ q: "Sample question?", a: "Sample approved response." }], claims_to_avoid: ["Sample claim to avoid"] }))] });
  const body = mainOf(await (await picTopicPage(dashOf(f), "sample-canister", "topic-a")).text());
  assert.match(body, /Distributor&#x27;s talking guide/);
  assert.match(body, /data-pic-copy-src>Sample approved response\.<\/p>/);
  assert.match(body, /data-pic-copy>/);
  assert.doesNotMatch(body, /Claims to avoid|Sample claim to avoid/);
});

test("the health topic page: a topic whose relation is not published (the API's 404) and a bad topic slug are the neutral 404", async () => {
  const f = fake({ ...base(), [`${P}/topics/topic-x`]: [err(404, "not_found")] });
  const r = await picTopicPage(dashOf(f), "sample-canister", "topic-x");
  assert.equal(r.status, 404);
  assert.match(await r.text(), /Page not found\./);
  assert.equal((await picTopicPage(dashOf(fake({})), "sample-canister", "a/b")).status, 404);
});

test("a Distributor's Corner module: the backend's 403 is the 'not available' page with status 403; a bad module is a 404", async () => {
  const f = fake({ ...base(), [`${P}/distributor/qa`]: [err(403, "forbidden")] });
  const r = await picModulePage(dashOf(f), "sample-canister", "qa");
  assert.equal(r.status, 403);
  const body = mainOf(await r.text());
  assert.match(body, /This section is not available for your account\./);
  assert.doesNotMatch(body, /Copy Response/);
  assert.equal((await picModulePage(dashOf(fake({})), "sample-canister", "nope")).status, 404);
});

test("a Distributor's Corner module for a distributor: Q&A with Copy Response and the internal note kept apart", async () => {
  const f = fake({ ...base(), [`${P}/distributor/qa`]: [ok({ product: { slug: "sample-canister", name: "Sample Canister" }, items: [{ question: "Sample question?", response: "Sample response.", explanation: "Sample coaching.", topic: "", source: "Sample source" }] })] });
  const body = mainOf(await (await picModulePage(dashOf(f), "sample-canister", "qa")).text());
  assert.match(body, /<h1>Customer Q&amp;A<\/h1>/);
  assert.match(body, /data-pic-copy-src>Sample response\.<\/p>/);
  assert.match(body, /Sample coaching\./);
  assert.match(body, /Copy Response/);
});

test("the research page sends the filters and the page to the API and draws the records", async () => {
  const card = { id: "r1", title: "Sample study", year: "2020", authors: "", journal: "", study_type: "RCT", scope: "general", subject: "", topics: [], summary: "", findings: "", limitations: "", links: {} };
  const f = fake({ ...base(), [`${P}/research`]: [ok({ product: { slug: "sample-canister", name: "Sample Canister" }, publications: [card], total: 25, page: 2, filters: { topics: ["Sample Topic A"], ingredients: [], years: ["2020"], study_types: ["RCT"], scopes: [] } })] });
  const r = await picResearchPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/research/?year=2020&page=2&scope=%00bad"), "sample-canister");
  assert.equal(r.status, 200);
  const body = mainOf(await r.text());
  assert.deepEqual(f.calls.find((c) => c.path === `${P}/research`)?.body, { host: "demo.negosyotest.com", token: TOKEN, year: "2020", page: 2 });
  assert.match(body, /Sample study/);
  assert.match(body, /<select name="year">/);
  assert.match(body, /Page 2 of 3/);
  assert.equal(f.calls.filter((c) => c.path.startsWith(P)).length, 1); // one API call per page
  assert.match(body, /Sample Canister/);
});

test("the research filters take the real API shapes: {slug, name} topics, numeric years, and tokens drawn as words", async () => {
  const card = { id: "r1", title: "Sample study", year: 2020, authors: "", journal: "", study_type: "narrative_review", scope: "ingredient", subject: "", topics: [], summary: "", findings: "", limitations: "", links: {} };
  const filters = { topics: [{ slug: "sample-topic", name: "Sample Topic" }], ingredients: [], years: [2024, 2020], study_types: ["narrative_review"], scopes: ["finished_product"] };
  const f = fake({ ...base(), [`${P}/research`]: [ok({ product: { slug: "sample-canister", name: "Sample Canister" }, publications: [card], total: 25, page: 1, filters })] });
  const body = mainOf(await (await picResearchPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/research/"), "sample-canister")).text());
  assert.match(body, /<option value="sample-topic">Sample Topic<\/option>/);
  assert.match(body, /<option value="2024">2024<\/option>/);
  assert.match(body, /<option value="narrative_review">Narrative review<\/option>/);
  assert.match(body, /<option value="finished_product">Finished product<\/option>/);
  assert.match(body, /<span class="pic-type">Narrative review<\/span>/);
});

const card = (over: Record<string, unknown> = {}) => ({ id: "r1", title: "Sample study", year: 2020, authors: "", journal: "", study_type: "randomized_controlled_trial", scope: "ingredient", subject: "", topics: [], summary: "Study summary.", findings: "", limitations: "", links: {}, ...over });

test("a research card shows 'Relevance to this product' apart from the study summary, only when the API gives product_relevance", async () => {
  const rel = { interpretation: [{ type: "p", text: "Sample interpretation." }], evidence_scope: "ingredient", limitations: "Sample limit." };
  const f = fake({ ...base(), [`${P}/research`]: [ok({ product: { slug: "sample-canister", name: "Sample Canister" }, publications: [card({ product_relevance: rel }), card({ id: "r2", title: "Plain study", product_relevance: null })], total: 2, page: 1, filters: {} })] });
  const body = mainOf(await (await picResearchPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/research/"), "sample-canister")).text());
  assert.equal(body.match(/Relevance to this product/g)?.length, 2); // heading + aria-label of the one card that has it
  assert.match(body, /<div class="pic-relevance"[^>]*><h4>Relevance to this product<\/h4>[^]*Sample interpretation\.[^]*Sample limit\./);
  assert.ok(body.indexOf("Study summary.") < body.indexOf("pic-relevance"));
  assert.match(body, /Randomized controlled trial/);
});

const FILE = (id = "2", part = "download") => dashOf(fake({}), `http://www.santetest.com/dashboard/pic-files/${id}/${part}/`);

test("restricted files: the API's relative routes become this site's relay, absolute https stays direct, the token is never in a link", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ downloads: [{ title: "Private sheet", type: "pdf", size_bytes: 2048, url: "/member/pic/files/7/download/" }, { title: "Public sheet", type: "pdf", size_bytes: 0, url: "https://abc123.public.blob.vercel-storage.com/pic/s.pdf" }, { title: "Odd", type: "pdf", size_bytes: 0, url: "/member/pic/files/x/download/" }] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.match(body, /href="\/dashboard\/pic-files\/7\/download\/"/);
  assert.match(body, /href="https:\/\/abc123\.public\.blob\.vercel-storage\.com\/pic\/s\.pdf"/);
  assert.doesNotMatch(body, /\/member\/pic\/files/);
  assert.equal(body.includes(TOKEN), false);
});

test("the file relay posts the member session, keeps Content-Type and Content-Disposition, and is no-store", async () => {
  const calls: { url: string; body: unknown }[] = [];
  const d = FILE();
  const f = fake({ ...base() });
  const gate = dashOf(f); d.calls = { env, log: () => {}, fetchImpl: ((url: string, init: RequestInit) => {
    if (url.includes("/pic/files/")) { calls.push({ url, body: JSON.parse(String(init.body)) }); return Promise.resolve(new Response("%PDF-1.4 sample", { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="sheet.pdf"' } })); }
    return gate.calls.fetchImpl!(url, init);
  }) as never };
  const r = await picFilePage(d, "2", "download");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/pdf");
  assert.equal(r.headers.get("content-disposition"), 'attachment; filename="sheet.pdf"');
  assert.match(r.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(await r.text(), "%PDF-1.4 sample");
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/storefront\/v1\/member\/pic\/files\/2\/download\/$/);
  assert.deepEqual(calls[0].body, { host: "demo.negosyotest.com", token: TOKEN });
});

for (const [status, expect, text] of [[403, 403, /Not available/], [503, 503, /File not available right now/], [404, 404, /Page not found/]] as const) {
  test(`the file relay: the API's ${status} is the page with status ${expect}`, async () => {
    const f = fake({ ...base() });
    const gate = dashOf(f);
    const d = FILE();
    d.calls = { env, log: () => {}, fetchImpl: ((url: string, init: RequestInit) => {
      if (url.includes("/pic/files/")) return Promise.resolve(Response.json({ error: { code: "x", message: "x" } }, { status }));
      return gate.calls.fetchImpl!(url, init);
    }) as never };
    const r = await picFilePage(d, "2", "preview");
    assert.equal(r.status, expect);
    assert.match(await r.text(), text);
  });
}

test("the file relay refuses a bad id or part before any call", async () => {
  for (const [id, part] of [["x", "download"], ["2", "other"], ["99999999999", "preview"]]) assert.equal((await picFilePage(FILE(), id, part)).status, 404);
});

test("the marketing module draws the thumbnail the API sends as a plain URL, and relays restricted preview and download routes", async () => {
  const f = fake({ ...base(), [`${P}/distributor/marketing`]: [ok({ product: { slug: "sample-canister", name: "Sample Canister" }, items: [{ title: "Caption sheet", type: "caption", thumb: BLOB, description: "", size_bytes: 192, preview_url: "/member/pic/files/1/preview/", download_url: "/member/pic/files/1/download/", copy_text: "Sample caption." }] })] });
  const body = mainOf(await (await picModulePage(dashOf(f), "sample-canister", "marketing")).text());
  assert.match(body, new RegExp(`<img src="${BLOB.replace(/[.]/g, "\\.")}"`));
  assert.match(body, /href="\/dashboard\/pic-files\/1\/preview\/"/);
  assert.match(body, /href="\/dashboard\/pic-files\/1\/download\/"/);
  assert.doesNotMatch(body, /\/member\/pic\/files/);
});

for (const type of ["text/html; charset=utf-8", "image/svg+xml"]) {
  test(`the file relay never serves ${type} inline: octet-stream and attachment, even for a preview`, async () => {
    const gate = dashOf(fake({ ...base() }));
    const d = FILE();
    d.calls = { env, log: () => {}, fetchImpl: ((url: string, init: RequestInit) => {
      if (url.includes("/pic/files/")) return Promise.resolve(new Response("<script>1</script>", { status: 200, headers: { "Content-Type": type, "Content-Disposition": 'inline; filename="x.html"' } }));
      return gate.calls.fetchImpl!(url, init);
    }) as never };
    const r = await picFilePage(d, "2", "preview");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "application/octet-stream");
    assert.equal(r.headers.get("content-disposition"), "attachment");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  });
}

/* ---- PIC FE-3: the education video (spec 9.5), a usage step's video (12.1) and a gallery video (21.2): Bunny Stream only (ruling BUNNY-ONLY-VIDEO) ----- */
const LIB = "12345";
const GUID = (n: number) => `0123abcd-0123-0123-0123-${String(n).padStart(12, "0")}`;
const BUNNY = (n: number) => `https://iframe.mediadelivery.net/embed/${LIB}/${GUID(n)}`;
const VID = (n: number, over: Record<string, unknown> = {}) => ({ title: `Sample video ${n}`, description: `Sample description ${n}`, url: BUNNY(n), poster: null, transcript: "", featured: false, ...over });
async function pageOf(over: Record<string, unknown>, tab = ""): Promise<string> {
  const f = fake({ ...base(), [P]: [ok(PRODUCT(over))] });
  const r = await picDetailPage(dashOf(f, `http://www.santetest.com/dashboard/products/sample-canister/${tab}`), "sample-canister");
  assert.equal(r.status, 200);
  return mainOf(await r.text());
}

test("videos: none (or none with a valid Bunny address) draws no section, no heading and no placeholder", async () => {
  const other = ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://vimeo.com/123456789", "https://player.vimeo.com/video/123456789",
    "http://iframe.mediadelivery.net/embed/1/0123abcd-0123", "https://videos.example.test/watch/1", "javascript:alert(1)", "https://iframe.mediadelivery.net/embed/abc/xyz"];
  for (const videos of [[], ...other.map((url) => [VID(1, { url })])]) {
    const main = await pageOf({ videos });
    assert.doesNotMatch(main, /pic-edu|pic-video|Product Education Video|Play video|Watch video|youtube|vimeo/i);
  }
  assert.doesNotMatch(await pageOf({}), /pic-edu|pic-video/); // the key missing altogether
});

test("videos: a video on another host is dropped and the Bunny ones remain, never a link to another site", async () => {
  const main = await pageOf({ videos: [VID(1, { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", featured: true }), VID(2), VID(3, { url: "https://vimeo.com/123456789" })] });
  assert.match(main, /class="pic-about-video"/); // one left: it takes the About slot though the featured one was dropped
  assert.doesNotMatch(main, /pic-video-title/); // the About video shows no caption
  assert.match(aboutOf(main), /data-title="Sample video 2"/);
  assert.doesNotMatch(main, /youtube|vimeo|More videos/i);
});

test("videos: the featured one leads in the section, the others follow as a compact list in the API's order", async () => {
  const main = await pageOf({ videos: [VID(1), VID(2, { featured: true }), VID(3)] });
  assert.deepEqual([...main.matchAll(/class="pic-video-title">([^<]+)</g)].map((m) => m[1]), ["Sample video 1", "Sample video 3"]); // the featured one has no caption
  assert.match(aboutOf(main), /data-title="Sample video 2"/);
  assert.doesNotMatch(aboutOf(main), /pic-video-title/);
  assert.match(main, /<h2 id="pic-edu-h" class="pic-edu-more">More videos<\/h2>/);
  assert.equal([...main.matchAll(/pic-video pic-video-row/g)].length, 2);
  assert.equal(orderVideos([{ featured: false, n: 1 }, { featured: false, n: 2 }])?.main.n, 1); // no featured: the first
  assert.equal(orderVideos([]), null);
});

test("videos: a single video is a singular heading; the poster is shown only from the media store; the description is escaped text", async () => {
  const main = await pageOf({ videos: [VID(1, { poster: { url: BLOB, alt: "p" }, description: "<script>x</script>" })], media_library: [ML("v1", "video", "Sample video 1", { embed_url: BUNNY(1), thumb_url: BLOB, poster_url: BLOB })] });
  assert.match(main, /class="pic-about-video"/);
  assert.doesNotMatch(main, /More videos/);
  assert.doesNotMatch(main.slice(0, main.indexOf('data-pic-panel="media"')), /pic-video-poster/); // the funnel's autoplaying frame has no poster
  assert.match(main.slice(main.indexOf('data-pic-panel="media"')), /<a class="ml-thumb"[^>]*data-kind="video"[^>]*><img src="https:\/\/abc123\.public\.blob\.vercel-storage\.com\/pic\/a\.png" alt="" loading="lazy">/); // the poster is the card's picture
  assert.match(main, /&lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(main, /<script>x/);
  const off = await pageOf({ videos: [VID(1, { poster: { url: "https://evil.example.test/p.png", alt: "" } })], media_library: [ML("v1", "video", "Sample video 1", { embed_url: BUNNY(1), thumb_url: "https://evil.example.test/p.png", poster_url: "https://evil.example.test/p.png" })] });
  assert.doesNotMatch(off, /evil\.example/);
  assert.doesNotMatch(off.slice(off.indexOf('data-pic-panel="media"')), /evil\.example/);
  assert.match(off.slice(off.indexOf('data-pic-panel="media"')), /data-kind="video"/); // the card is still there, without that picture
});

test("videos: the Overview video is the funnel's autoplaying frame; the other Bunny videos are click-to-play tiles (no iframe at load, no autoplay)", async () => {
  const main = await pageOf({ videos: [VID(1, { title: "T <b>" }), VID(2, { title: "Second" })], media_library: [ML("v1", "video", "T <b>", { embed_url: BUNNY(1) }), ML("v2", "video", "Second", { embed_url: BUNNY(2) })] });
  const ov = main.slice(0, main.indexOf('data-pic-panel="media"'));
  // the featured video: iframe in the page at load with the funnel's query, no poster, the green button over it
  assert.match(ov, /<div class="pic-video-frame" data-pic-vframe data-pic-auto data-embed="[^"]+"[^>]*><iframe class="pic-video-iframe" referrerpolicy="strict-origin-when-cross-origin" src="https:\/\/iframe\.mediadelivery\.net\/embed\/[^"?]+\?autoplay=true&amp;loop=false&amp;muted=true&amp;preload=true&amp;responsive=true&amp;playsinline=true&amp;disableIosPlayer=true"/);
  assert.match(ov, /allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;" allowfullscreen="true"/);
  assert.match(ov, /<button type="button" data-pic-restart class="pp-reel-play pic-reel-btn" aria-label="Play video with sound"><span class="pp-reel-icon"><svg viewBox="0 0 24 24" class="pp-reel-tri"/);
  assert.doesNotMatch(ov.slice(ov.indexOf("data-pic-auto"), ov.indexOf("data-pic-restart")), /pic-video-poster/);
  // the More videos tile: load-on-click
  const more = ov.slice(ov.indexOf("More videos"));
  assert.match(more, new RegExp(`<div class="pic-video-frame" data-pic-vframe data-embed="${BUNNY(2).replace(/[.]/g, "\\.")}" data-title="Second">`));
  assert.match(more, new RegExp(`<a class="pp-reel-play pic-video-play" href="${BUNNY(2).replace(/[.]/g, "\\.")}" target="_blank" rel="noopener noreferrer" data-pic-play>`));
  assert.doesNotMatch(more, /<iframe|autoplay/i);
  // the Media Library: every video is a card that opens the preview popup on a click; no player is in the page, none autoplays
  const media = main.slice(main.indexOf('data-pic-panel="media"'));
  assert.match(media, /data-ml-open data-kind="video"/);
  assert.doesNotMatch(media, /<iframe|data-pic-auto|autoplay/i);
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.match(js, /Copied verbatim from public\/assets\/sante\/js\/pack-landing\.js/);
  assert.match(js, /setLoop",false\);send\("setCurrentTime",0\);send\("unmute"\)/);
  assert.match(js, /pause:function\(\)\{send\("pause"\);\}/); // the helper can pause
  assert.match(js, /autoPlayers\.forEach\(function \(a\) \{ var pn = a\.frame\.closest\("\[data-pic-panel\]"\); if \(pn && pn\.hidden\) a\.bn\.pause\(\); \}\)/); // show() (tabs and popstate) pauses the hidden panel's video
  assert.doesNotMatch(js, /a\.bn\.(restart|play)\(/); // never resumed automatically
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-page \.pic-video-frame \{[^}]*border-radius: 20px; background: #0b3d1c;[^}]*0 0 0 5px #fff/);
  assert.match(css, /\.pic-page \.pp-reel-icon \{[^}]*width: 5rem; height: 5rem;[^}]*background: #499e3c/);
});

test("videos: the embed address is the Academy's Bunny Stream rule only: https, iframe.mediadelivery.net, /embed or /play/<library>/<video>, no port, user or fragment", () => {
  assert.equal(embedUrl(BUNNY(1)), BUNNY(1));
  assert.equal(embedUrl(`https://iframe.mediadelivery.net/play/${LIB}/${GUID(2)}?autoplay=true`), `https://iframe.mediadelivery.net/play/${LIB}/${GUID(2)}`); // the query (autoplay) is dropped
  assert.equal(embedUrl(BUNNY(1), []), ""); // the host must be in the list
  for (const bad of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "https://vimeo.com/123456789",
    "https://player.vimeo.com/video/123456789", "https://player.mediadelivery.net/embed/12345/0123abcd-0123", "https://iframe.mediadelivery.net.evil.test/embed/12345/0123abcd-0123",
    "http://iframe.mediadelivery.net/embed/12345/0123abcd-0123", "https://user@iframe.mediadelivery.net/embed/12345/0123abcd-0123", "https://iframe.mediadelivery.net:8443/embed/12345/0123abcd-0123",
    "https://iframe.mediadelivery.net/embed/12345/0123abcd-0123#x", "https://iframe.mediadelivery.net/embed/abc/0123abcd-0123", "https://iframe.mediadelivery.net/watch/12345/0123abcd-0123", "not a url", ""]) {
    assert.equal(embedUrl(bad), "", bad);
  }
});

test("videos: the transcript is expandable text in paragraphs, only when there is one", async () => {
  const main = await pageOf({ videos: [VID(1, { transcript: "First line.\n\nSecond <b>line</b>." }), VID(2)] });
  assert.equal([...main.matchAll(/<details class="pic-transcript"><summary>Transcript<\/summary>/g)].length, 1);
  assert.match(main, /<div class="pic-transcript-tx"><p>First line\.<\/p><p>Second &lt;b&gt;line&lt;\/b&gt;\.<\/p><\/div>/);
  assert.doesNotMatch(main, /<details class="pic-transcript" open/);
});

test("videos: a usage step's video sits in that step, with its own title and transcript; a step with only a Bunny video is kept, one with only another host's is dropped", async () => {
  const usage = { steps: [
    { n: 1, title: "Measure", text: "One scoop.", image: null, video: { title: "How to measure", description: "Short clip", url: BUNNY(1), poster: null, transcript: "Scoop it." } },
    { n: 2, title: "Mix", text: "Stir.", image: null, video: { title: "Other site", description: "", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", poster: null, transcript: "" } },
    { n: 3, title: "", text: "", image: null, video: { title: "Enjoy clip", description: "", url: BUNNY(3), poster: null, transcript: "" } },
    { n: 4, title: "", text: "", image: null, video: { title: "Nothing else", description: "", url: "https://vimeo.com/123456789", poster: null, transcript: "" } },
  ], recommended: "", storage: "", precautions: [] };
  const main = await pageOf({ usage });
  const li = [...main.matchAll(/<li><span class="pic-step-n"[\s\S]*?<\/li>/g)].map((m) => m[0]);
  assert.equal(li.length, 3);
  assert.match(li[0], /<h3>Measure<\/h3>[\s\S]*<h4 class="pic-video-title">How to measure<\/h4>[\s\S]*Scoop it\./);
  assert.match(li[0], new RegExp(`data-embed="${BUNNY(1).replace(/[.]/g, "\\.")}"`));
  assert.doesNotMatch(li[1], /pic-video|youtube/); // the step stays (it has text); its other-host video is dropped
  assert.match(li[2], /Enjoy clip/);
  assert.doesNotMatch(main, /pic-edu|Nothing else|vimeo/);
  const only = await pageOf({ usage: { steps: [{ n: 1, title: "", text: "", image: null, video: { title: "x", description: "", url: "https://vimeo.com/123456789", poster: null, transcript: "" } }], recommended: "", storage: "", precautions: [] } });
  assert.doesNotMatch(only, /data-pic-panel="usage"/); // nothing left to show: no How to Use tab
});

test("videos: a gallery video is a video tile that plays in the stage, never an <img> of the link", async () => {
  const gallery = [{ url: BLOB, alt: "Front", kind: "packaging" }, { url: BUNNY(9), alt: "Product video", kind: "video" }, { url: BLOB2, alt: "Label", kind: "label" }];
  const main = await pageOf({ gallery });
  assert.doesNotMatch(main, /<img[^>]*mediadelivery/);
  assert.match(main, /<div class="pic-stage-video" data-pic-svideo="0" hidden>/);
  assert.match(main, new RegExp(`data-embed="${BUNNY(9).replace(/[.]/g, "\\.")}"`));
  assert.match(main, /<button type="button" class="pic-thumb pic-thumb-video" data-video="0" aria-label="Play video 1: Product video" aria-pressed="false">/);
  assert.match(main, /aria-label="Show photo 1 of 3" aria-pressed="true"/);
  assert.match(main, /aria-label="Show photo 3 of 3" aria-pressed="false"/);
  assert.match(main, /<img src="https:\/\/abc123\.public\.blob\.vercel-storage\.com\/pic\/a\.png" alt="Front" decoding="async" data-pic-main>/);
});

test("videos: a gallery that starts on a video shows its tile and hides the stage image; a lone video has no thumbnails; a non-Bunny video is dropped", async () => {
  const first = await pageOf({ gallery: [{ url: BUNNY(9), alt: "Intro", kind: "video" }, { url: BLOB, alt: "Front", kind: "packaging" }] });
  assert.match(first, /data-pic-main hidden>/);
  assert.match(first, /<div class="pic-stage-video" data-pic-svideo="0">/);
  assert.match(first, /pic-thumb pic-thumb-video" data-video="0" aria-label="Play video 1: Intro" aria-pressed="true"/);
  const lone = await pageOf({ gallery: [{ url: BUNNY(9), alt: "Intro", kind: "video" }] });
  assert.match(lone, /data-pic-svideo="0"/);
  assert.doesNotMatch(lone, /pic-thumbs|data-pic-main/);
  const bad = await pageOf({ gallery: [{ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", alt: "Bad", kind: "video" }] });
  assert.match(bad, /No product photo yet/); // nothing usable: the placeholder, not a broken tile
  const mixed = await pageOf({ gallery: [{ url: BLOB, alt: "Front", kind: "packaging" }, { url: "https://vimeo.com/123456789", alt: "Bad", kind: "video" }] });
  assert.doesNotMatch(mixed, /vimeo|pic-thumbs|pic-stage-video/);
});

test("videos: the block helper draws nothing for an invalid or non-Bunny address", () => {
  for (const url of ["ftp://x", "https://youtu.be/dQw4w9WgXcQ", "https://v.example.test/1"]) assert.equal(videoBlock({ title: "t", description: "", url, poster: null, transcript: "" }).value, "");
  assert.match(videoBlock({ title: "t", description: "d", url: BUNNY(1), poster: null, transcript: "" }).value, /Play video/);
  assert.match(videoBlock({ title: "t", description: "d", url: BUNNY(1), poster: null, transcript: "" }, { compact: true }).value, /data-embed/); // list rows play in place too
});

test("the product pages' policy frames exactly iframe.mediadelivery.net and nothing else; the default and the lesson policies are unchanged", async () => {
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as Rule[];
  const policyFor = (path: string) => rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test(path))
    .flatMap((r) => r.headers.filter((h) => h.key === "Content-Security-Policy").map((h) => h.value));
  for (const path of ["/dashboard/products/", "/dashboard/products", "/dashboard/products/sante-barley/", "/dashboard/products/sante-barley/wellness/immune/", "/dashboard/products/sante-barley/distributor/qa/", "/dashboard/products/category/x/"]) {
    const hit = policyFor(path);
    assert.equal(hit.length, 1, `${path}: one policy only`);
    assert.match(hit[0], /(^|; )frame-src https:\/\/iframe\.mediadelivery\.net(;|$)/, path);
    assert.doesNotMatch(hit[0], /youtube|vimeo|player\.mediadelivery|facebook|media-src|blob:|unsafe-eval/, path);
    assert.match(hit[0], /script-src 'self'(;|$)/);
    assert.match(hit[0], /frame-ancestors 'none'/);
  }
  for (const path of ["/dashboard/", "/dashboard/product/", "/dashboard/pic-files/1/download/", "/dashboard/productsx/", "/products/", "/dashboard/training/"]) {
    const hit = policyFor(path);
    assert.equal(hit.length, 1, path);
    assert.doesNotMatch(hit[0], /frame-src/, path);
  }
});

/* ---- PIC FE-4: the featured video right of the Overview (PIC-VIDEO-RIGHT-OF-OVERVIEW), the referral hint (SANTE-REF-PER-MEMBER) ----- */
const IMG = { url: BLOB, alt: "Supporting" };
const aboutOf = (main: string) => main.match(/<section class="pic-card pic-about[\s\S]*?<\/section>/)?.[0] ?? "";

test("FE-4: with a video, it sits in the About card's right column in place of the supporting image; no separate education section", async () => {
  const main = await pageOf({ about: { blocks: [{ type: "p", text: "Sample about text." }], image: IMG }, videos: [VID(1, { poster: { url: BLOB, alt: "p" } })] });
  const about = aboutOf(main);
  assert.match(about, /class="pic-card pic-about has-video"/);
  assert.match(about, /<div class="pic-about-tx">[\s\S]*Sample about text\.[\s\S]*<\/div>\s*<div class="pic-about-video">[\s\S]*data-pic-vframe[\s\S]*data-pic-restart/);
  assert.doesNotMatch(about, /pic-video-title/); // no visible caption under the featured video
  assert.doesNotMatch(about, /pic-about-img/);
  assert.doesNotMatch(main, /pic-edu|Product Education|More videos/);
  const ov = main.slice(0, main.indexOf('data-pic-panel="media"'));
  assert.equal([...ov.matchAll(/data-pic-vframe/g)].length, 1); // the Overview; the Media Library tab lists it again
});

test("FE-4 (round 4): without a video, the supporting image moves to the Why it stands out column (once) and no video markup is drawn", async () => {
  const main = await pageOf({ about: { blocks: [{ type: "p", text: "Sample about text." }], image: { url: BLOB2, alt: "Supporting" } }, videos: [] });
  const about = aboutOf(main);
  assert.doesNotMatch(about, /pic-about-img|has-img/);
  assert.equal([...main.matchAll(new RegExp(`<figure class="pic-ovimg"><img src="${BLOB2.replace(/[.]/g, "\\.")}"`, "g"))].length, 1);
  assert.doesNotMatch(main, /pic-about-video|pic-video|pic-edu/);
});

test("FE-4: extra videos make a More videos list under the overview; one video makes none", async () => {
  const main = await pageOf({ videos: [VID(1), VID(2, { featured: true }), VID(3)] });
  assert.match(aboutOf(main), /Sample video 2/);
  assert.doesNotMatch(aboutOf(main), /Sample video [13]/);
  assert.match(main, /More videos[\s\S]*Sample video 1[\s\S]*Sample video 3/);
  assert.equal([...main.matchAll(/<h4 class="pic-video-title">/g)].length, 2); // the More videos rows still show their titles
  assert.equal([...main.matchAll(/pic-video pic-video-row/g)].length, 2);
  assert.doesNotMatch(await pageOf({ videos: [VID(1)] }), /More videos|pic-edu/);
});

test("FE-4: the referral hint shows only when the order is enabled and ref_applied is not true (a missing key counts as false)", async () => {
  const url = "https://partner.mysante.com/p/storefront-sphn01005?country=PH";
  const hint = new RegExp(`<p class="pic-order-hint"><a href="${REF_SETTINGS_PATH.replace(/[#/]/g, "\\$&")}">Add your Santé referral code in Account settings</a></p>`);
  assert.match(await pageOf({ order: { url, enabled: true, note: "" } }), hint); // key missing
  assert.match(await pageOf({ order: { url, enabled: true, note: "", ref_applied: false } }), hint);
  assert.doesNotMatch(await pageOf({ order: { url, enabled: true, note: "", ref_applied: true } }), /pic-order-hint|referral code/);
  assert.doesNotMatch(await pageOf({ order: { url: null, enabled: false, note: "" } }), /pic-order-hint|referral code/);
});

/* ---- PIC display groups (API contract v1, ClickUp z8uq9mqc4d): fixtures only, the backend branch does not exist yet ---- */

const PACK = { key: "pack", label: "Pack", values: [{ key: "200g", label: "200 g Santé Barley" }, { key: "maxnz100", label: "100 g Santé Barley Max NZ" }] };
const SWEET = { key: "sweetener", label: "Sweetener", values: [{ key: "stevia", label: "With Stevia" }, { key: "none", label: "No Added Sweetener" }] };
const it = (slug: string, pack: string, sweetener: string) => ({ slug, options: { pack, sweetener } });
const FULL = [it("c200-stevia", "200g", "stevia"), it("c200-none", "200g", "none"), it("max-stevia", "maxnz100", "stevia"), it("max-none", "maxnz100", "none")];
const GROUP = (selected: string, over: Record<string, unknown> = {}) => ({
  slug: "barley-canisters", title: "Santé Barley Canisters", description: "Group description.", selected, default: "c200-stevia",
  option_groups: [PACK, SWEET], items: FULL, ...over,
});
const groupPage = async (selected: string, over: Record<string, unknown> = {}, extra: Record<string, unknown> = {}, tab = ""): Promise<string> => {
  const f = fake({ ...base(), "member/pic/products/c200-stevia": [ok(PRODUCT({ slug: selected, group: GROUP(selected, over), ...extra }))] });
  const r = await picDetailPage(dashOf(f, `http://www.santetest.com/dashboard/products/c200-stevia/${tab}`), "c200-stevia");
  assert.equal(r.status, 200);
  return mainOf(await r.text());
};
const heroMiddle = (m: string): string => m.slice(m.indexOf('<div class="pic-h-rest">'), m.indexOf('<div class="pic-h-glance">'));

test("grouped detail: the h1 and the crumb are the group title, the group description replaces the variant's, the pack wording is not repeated", async () => {
  const m = await groupPage("c200-stevia");
  assert.match(m, /<h1 id="pic-title">Santé Barley Canisters<\/h1>/);
  assert.match(m, /<span aria-current="page">Santé Barley Canisters<\/span>/);
  assert.match(heroMiddle(m), /<p class="pic-desc">Group description\.<\/p>/);
  assert.doesNotMatch(m, /A sample description\./);
  assert.doesNotMatch(m, /class="pic-variant"/); // "With Sample Sweetener · 200g Canister" is conveyed by the selectors
  assert.doesNotMatch(m, /Sample Canister &lt;b&gt;/);
});

test("grouped detail: two native radio groups above the order button, one bullet per option, the selected one checked, no button look", async () => {
  const m = await groupPage("c200-stevia");
  const mid = heroMiddle(m);
  assert.ok(mid.indexOf("data-pic-variants") < mid.indexOf("data-pic-order"), "the selectors sit directly above the order button");
  assert.ok(mid.indexOf("data-pic-variants") > mid.indexOf('class="pic-desc"'));
  assert.equal([...mid.matchAll(/<fieldset class="pic-vgroup" data-pic-vgroup>/g)].length, 2); // a real group: fieldset + legend
  assert.match(mid, /<legend class="pic-vlabel">Pack<\/legend>/);
  assert.match(mid, /<legend class="pic-vlabel">Sweetener<\/legend>/);
  assert.match(mid, /<label class="pic-vopt is-on"><input class="pic-vradio" type="radio" name="pic-vg-pack" value="c200-stevia" checked data-pic-variant="c200-stevia" data-href="\/dashboard\/products\/c200-stevia\/"><span class="pic-vdot" aria-hidden="true"><\/span><span class="pic-vtext">200 g Santé Barley<\/span><\/label>/);
  assert.match(mid, /<label class="pic-vopt"><input class="pic-vradio" type="radio" name="pic-vg-pack" value="max-stevia" data-pic-variant="max-stevia" data-href="\/dashboard\/products\/max-stevia\/">[\s\S]*?<span class="pic-vtext">100 g Santé Barley Max NZ<\/span><\/label>/); // changing the pack keeps the sweetener
  assert.match(mid, /name="pic-vg-sweetener" value="c200-none" data-pic-variant="c200-none" data-href="\/dashboard\/products\/c200-none\/"/);
  assert.equal([...mid.matchAll(/ checked /g)].length, 2); // one selected in each group
  assert.equal([...mid.matchAll(/name="pic-vg-pack"/g)].length, 2); // one shared name per group: only one can be selected
  assert.equal([...mid.matchAll(/name="pic-vg-sweetener"/g)].length, 2);
  assert.doesNotMatch(mid, /is-off|pic-vfixed|disabled/);
  const vars = mid.slice(mid.indexOf("data-pic-variants"), mid.indexOf("data-pic-order"));
  assert.doesNotMatch(vars, /<button|<a |<svg|role="radio"|role="radiogroup"|aria-checked|pic-btn/); // not a button, not a link, no check mark: nothing like the order button
  assert.match(mid, /Order on Santé Official Website/);
});

test("vertical menu: the Partnership layout (menu card left, no card or header around the right-column content), same tabs and labels, active item marked, phone rule present", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const body = await (await picDetailPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/?tab=media"), "sample-canister")).text();
  assert.match(body, /<div class="pic-vm">\s*<nav class="pic-vmenu" role="tablist" aria-orientation="vertical"/);
  assert.doesNotMatch(body, /pic-tabbar|class="pic-tabs"|class="pic-tab"/);
  assert.match(body, /class="pic-vtab active" role="tab" id="pic-tab-media"/);
  assert.match(body, /class="pic-vtab" role="tab" id="pic-tab-overview"/);
  assert.match(body, /<section class="pic-panel" role="tabpanel" id="pic-panel-media" aria-labelledby="pic-tab-media" data-pic-panel="media"><div class="pic-vcontent">/);
  assert.doesNotMatch(body, /pic-vcard|pic-vhead|pic-vtitle/);
  assert.equal(tabIds(body)[0], "overview");
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-vtab\.active \{[^}]*border-left-color/);
  assert.match(css, /@media \(max-width: 899px\) \{\s*\.pic-vm \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 899px\)[^@]*\.pic-vmenu \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(css, /\.pic-vlbl \{[^}]*(nowrap|ellipsis)/);
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.match(js, /ArrowDown/);
});

test("the selected SKU stays in the address: each link is its own slug; ?tab= is kept", async () => {
  const m = await groupPage("max-none", {}, {}, "?tab=faqs");
  assert.match(m, /value="max-none" checked data-pic-variant="max-none" data-href="\/dashboard\/products\/max-none\/"/);
  const withTab = await (async () => {
    const f = fake({ ...base(), "member/pic/products/c200-stevia": [ok(PRODUCT({ slug: "c200-stevia", group: GROUP("c200-stevia"), faqs: [{ q: "Q?", a_blocks: [{ type: "p", text: "A." }], category: "" }] }))] });
    return mainOf(await (await picDetailPage(dashOf(f, "http://www.santetest.com/dashboard/products/c200-stevia/?tab=faqs"), "c200-stevia")).text());
  })();
  assert.match(withTab, /pic-tab-faqs"[^>]*aria-selected="true"/);
  assert.match(withTab, /data-pic-variant="max-stevia" data-href="\/dashboard\/products\/max-stevia\/\?tab=faqs"/);
});

test("one option group with a single value is a fixed fact, not a selector (Sachets: pack selector, Stevia fixed)", async () => {
  const pack = { key: "pack", label: "Pack", values: [{ key: "10", label: "10 sachets" }, { key: "30", label: "30 sachets" }] };
  const only = { key: "sweetener", label: "Sweetener", values: [{ key: "stevia", label: "With Stevia" }] };
  const m = await groupPage("s10", { option_groups: [pack, only], items: [{ slug: "s10", options: { pack: "10", sweetener: "stevia" } }, { slug: "s30", options: { pack: "30", sweetener: "stevia" } }], title: "Santé Barley Powder Sachets" });
  assert.equal([...m.matchAll(/<fieldset class="pic-vgroup"/g)].length, 1);
  assert.match(m, /<ul class="pic-vfixed" aria-label="Fixed details"><li><strong>Sweetener:<\/strong> With Stevia<\/li><\/ul>/);
  assert.match(m, /data-pic-variant="s30"/);
  assert.doesNotMatch(m, /class="pic-variant"/);
});

test("a group with one live item shows no selector and no fixed facts; its title and group description still lead, and the variant's pack line stays", async () => {
  const m = await groupPage("only", { items: [it("only", "200g", "stevia")], title: "Santé Barley Capsules" });
  assert.doesNotMatch(m, /data-pic-variants|<fieldset|type="radio"|pic-vfixed/);
  assert.match(m, /<h1 id="pic-title">Santé Barley Capsules<\/h1>/);
  assert.match(m, /<p class="pic-variant">With Sample Sweetener · 200g Canister<\/p>/);
  assert.match(m, /Order on Santé Official Website/);
});

test("sparse combinations: a value with no item for the earlier choices is disabled with its reason; an unmatched later choice moves to the first valid value", async () => {
  // Max NZ exists only with Stevia: no-sweetener cannot go with it
  const items = [it("c200-stevia", "200g", "stevia"), it("c200-none", "200g", "none"), it("max-stevia", "maxnz100", "stevia")];
  const m = await groupPage("max-stevia", { items });
  assert.match(m, /<label class="pic-vopt is-off"><input class="pic-vradio" type="radio" name="pic-vg-sweetener" value="" disabled aria-describedby="pic-vr-sweetener-none"><span class="pic-vdot" aria-hidden="true"><\/span><span class="pic-vtext">No Added Sweetener<small id="pic-vr-sweetener-none">Not available with 100 g Santé Barley Max NZ<\/small><\/span><\/label>/);
  assert.equal([...m.matchAll(/disabled/g)].length, 1); // only the impossible one is disabled
  assert.match(m, /name="pic-vg-pack" value="c200-stevia" data-pic-variant="c200-stevia"/); // 200 g still reachable
  // from 200 g + none, switching the pack to Max NZ keeps what it can: none is invalid, so the first valid value (With Stevia)
  const g = { ...GROUP("c200-none"), items } as unknown as Parameters<typeof resolve>[0];
  assert.equal(resolve(g, { pack: "200g", sweetener: "none" }, 0, "maxnz100"), "max-stevia");
  assert.equal(resolve(g, { pack: "200g", sweetener: "none" }, 0, "200g"), "c200-none");
  assert.equal(resolve(g, { pack: "maxnz100", sweetener: "stevia" }, 1, "none"), null);
});

test("the selection rule works for any option names (Flavor and Pack Size), with no product knowledge", async () => {
  const flavor = { key: "flavor", label: "Flavor", values: [{ key: "mango", label: "Mango" }, { key: "berry", label: "Berry" }, { key: "plain", label: "Plain" }] };
  const size = { key: "size", label: "Pack Size", values: [{ key: "s", label: "Small" }, { key: "l", label: "Large" }] };
  const items = [{ slug: "mango-s", options: { flavor: "mango", size: "s" } }, { slug: "mango-l", options: { flavor: "mango", size: "l" } }, { slug: "berry-l", options: { flavor: "berry", size: "l" } }, { slug: "plain-s", options: { flavor: "plain", size: "s" } }];
  const g = { slug: "g", title: "Test", description: "", selected: "mango-s", default: "mango-s", option_groups: [flavor, size], items };
  const plan = variantPlan(g);
  assert.deepEqual(plan?.selectors.map((s) => s.group.label), ["Flavor", "Pack Size"]);
  const flavors = plan!.selectors[0].choices;
  assert.deepEqual(flavors.map((c) => [c.value.key, c.target]), [["mango", "mango-s"], ["berry", "berry-l"], ["plain", "plain-s"]]); // Berry only comes in Large: the size moves with it
  const sizes = plan!.selectors[1].choices;
  assert.deepEqual(sizes.map((c) => [c.value.key, c.target]), [["s", "mango-s"], ["l", "mango-l"]]);
  const lone = variantPlan({ ...g, selected: "plain-s" });
  assert.equal(lone!.selectors[1].choices.find((c) => c.value.key === "l")?.target, null); // Plain has no Large
  assert.equal(lone!.selectors[1].choices.find((c) => c.value.key === "l")?.reason, "Not available with Plain");
  const m = await groupPage("plain-s", { option_groups: [flavor, size], items });
  assert.match(m, /<legend class="pic-vlabel">Flavor<\/legend>/);
  assert.match(m, /<small id="pic-vr-size-l">Not available with Plain<\/small>/);
});

test("old backend: group absent or null leaves today's page unchanged; a group whose selected item is missing is dropped", async () => {
  const none = await groupPage("c200-stevia", {}, { group: null });
  const absent = await (async () => {
    const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
    return mainOf(await (await picDetailPage(dashOf(f), "sample-canister")).text());
  })();
  assert.match(absent, /<h1 id="pic-title">Sample Canister &lt;b&gt;<\/h1>/);
  assert.match(absent, /With Sample Sweetener · 200g Canister/);
  assert.match(absent, /A sample description\./);
  assert.doesNotMatch(absent, /data-pic-variants/);
  assert.doesNotMatch(none, /data-pic-variants/);
  const broken = await groupPage("ghost", { items: FULL });
  assert.doesNotMatch(broken, /data-pic-variants/);
  assert.match(broken, /<h1 id="pic-title">Sample Canister &lt;b&gt;<\/h1>/);
});

test("the group parser keeps live items only with valid option values; text is escaped", async () => {
  const bad = { ...GROUP("c200-stevia"), items: [...FULL, { slug: "x", options: { pack: "nope", sweetener: "stevia" } }, { slug: "", options: {} }], title: "<b>T</b>", description: "<i>D</i>" };
  const f = fake({ ...base(), "member/pic/products/c200-stevia": [ok(PRODUCT({ slug: "c200-stevia", group: bad }))] });
  const r = await productDetail({ host: "h", token: TOKEN, slug: "c200-stevia" }, { env, fetchImpl: f.fetchImpl, log: () => {} } as never);
  assert.ok(r.state === "ok");
  if (r.state === "ok") assert.deepEqual(r.product.group?.items.map((i) => i.slug), FULL.map((i) => i.slug));
  const m = await groupPage("c200-stevia", { title: "<b>T</b>", description: "<i>D</i>" });
  assert.doesNotMatch(m, /<b>T|<i>D/);
  assert.match(m, /&lt;b&gt;T&lt;\/b&gt;/);
});

test("order destination and photo follow the selected item's own page; the page carries the client script for the in-place swap, no inline script", async () => {
  const m = await groupPage("max-none", {}, { order: { url: "https://partner.mysante.com/p/storefront-spho04003?country=PH", enabled: true, note: "" }, gallery: [{ url: BLOB2, alt: "Max NZ front", kind: "packaging" }] });
  assert.match(m, /href="https:\/\/partner\.mysante\.com\/p\/storefront-spho04003\?country=PH"/);
  assert.match(m, /alt="Max NZ front"/);
  assert.doesNotMatch(m, /<script/);
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.match(js, /data-pic-variant/);
  assert.match(js, /DOMParser/);
  assert.match(js, /pushState/);
  assert.match(js, /popstate/);
});

test("the variant styles: a bullet, not a button (no filled green option, no check), unavailable muted, labels wrap, focus is a light-blue outline", () => {
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  const v = css.slice(css.indexOf(".pic-variants {"), css.indexOf("/* Product at a Glance"));
  assert.match(css, /\.pic-vradio:checked \+ \.pic-vdot::after \{[^}]*transform: scale\(1\)/); // the filled dot
  assert.match(css, /\.pic-vdot \{[^}]*border-radius: 50%/);
  assert.doesNotMatch(css, /\.pic-vopt\.is-on \{[^}]*background/); // no filled option
  assert.doesNotMatch(css, /\.pic-vopt \{[^}]*(background|border-radius: 10px)/);
  assert.match(css, /\.pic-vopt\.is-off \{[^}]*cursor: not-allowed/);
  assert.match(css, /\.pic-vopts \{[^}]*flex-wrap: wrap/);
  assert.match(css, /\.pic-vopt \{[^}]*overflow-wrap: anywhere/);
  assert.match(css, /\.pic-vradio:focus-visible \+ \.pic-vdot \{[^}]*outline: 3px solid #8EC9F5/);
  assert.doesNotMatch(v, /gold|#d4af37|#c9a227/i);
});

test("the client script handles radio changes (no link clicks, no custom arrow keys): one change, one swap", () => {
  const js = readFileSync(new URL("../public/assets/sante/js/pic-detail.js", import.meta.url), "utf8");
  assert.match(js, /addEventListener\("change"/);
  assert.match(js, /input\[type='radio'\]\[data-pic-variant\]/);
  assert.doesNotMatch(js, /a\[data-pic-variant\]|keydown.*pic-variant/);
});


test("round 4 Overview: the picture is the left column and the advantages the right (stacked on a phone); no picture: the text alone; the About image is never shown twice in a row", async () => {
  const mk = async (over: Record<string, unknown>) => {
    const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT(over))] })), "sample-canister")).text();
    return b.slice(b.indexOf('data-pic-panel="overview"'), b.indexOf('data-pic-panel="ingredients"') > 0 ? b.indexOf('data-pic-panel="ingredients"') : b.indexOf('data-pic-panel="media"'));
  };
  const both = await mk({});
  assert.match(both, /<div class="pic-duo is-both"><figure class="pic-ovimg">[\s\S]*<\/figure><section class="pic-card pic-adv"/); // image first = left, then the text
  const noPhoto = await mk({ gallery: [{ url: BLOB, alt: "A", kind: "packaging" }], about: null });
  assert.match(noPhoto, /<div class="pic-duo"><section class="pic-card pic-adv"/); // text only: full width (no is-both, no empty box)
  assert.doesNotMatch(noPhoto, /pic-ovimg/);
  // the editor-chosen supporting image (about.image) is the column picture and the About card does not draw it again
  const about = await mk({ about: { blocks: [{ type: "p", text: "About text" }], image: { url: BLOB2, alt: "About" } }, videos: [] });
  assert.doesNotMatch(about, /pic-about-img/);
  assert.match(about, new RegExp(`pic-ovimg"><img src="${BLOB2.replace(/[.]/g, "\\.")}" alt="About"`));
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css, /@media \(min-width: 640px\) \{\s*\.pic-duo\.is-both \{ grid-template-columns: 42fr 58fr; \}/);
});

test("round 4 Nutrition Facts: the nutrition facts image beside the details in two columns (stacked on a phone); the alt is '<product> nutrition facts'; no image: today's layout", async () => {
  const ING = { cards: [{ slug: "k", name: "Key one", image: null, short: "s", detail: [], role: "", precautions: "" }], full_list: "Sample list", nutrition: { serving_size: "10 g", servings: "20", rows: [{ label: "Energy", amount: "10", unit: "kcal", dv: "" }], label_image: null }, dietary: ["Vegan"] };
  const mk = async (over: Record<string, unknown>) => {
    const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ ingredients: ING, ...over }))] }), "http://www.santetest.com/dashboard/products/sample-canister/?tab=nutrition"), "sample-canister")).text();
    return b.slice(b.indexOf('data-pic-panel="ingredients"'), b.indexOf('data-pic-panel="media"'));
  };
  const withImg = await mk({ nutrition_facts_image: { url: BLOB, alt: "Sample Canister <b> nutrition facts" } });
  assert.match(withImg, /<div class="pic-nduo is-both">\s*<figure class="pic-nfacts"><a href="https:\/\/abc123\.public\.blob\.vercel-storage\.com\/pic\/a\.png" target="_blank" rel="noopener noreferrer"><img src="[^"]+" alt="Sample Canister &lt;b&gt; nutrition facts"/);
  // round 5: row 1 = the label photo (left) and Key Ingredients + Ingredients (right); the Nutrition Facts table card is full width BELOW both, then Dietary Information
  const row = withImg.slice(withImg.indexOf("pic-nduo"), withImg.indexOf("</div>\n</div>") > 0 ? withImg.indexOf("</div>\n</div>") : undefined);
  assert.match(row, /class="pic-ndetails">[\s\S]*Key Ingredients[\s\S]*>Ingredients</);
  assert.doesNotMatch(row, /Nutrition Facts<\/h2>/);
  const afterRow = withImg.slice(withImg.indexOf("</div>\n</div>"));
  assert.match(afterRow, /^<\/div>\n<\/div><section class="pic-card" aria-labelledby="pic-nut-h"><h2 id="pic-nut-h">Nutrition Facts<\/h2>[\s\S]*Dietary Information/);
  const css0 = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css0, /\.pic-nduo \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/); // one column on a phone
  const plain = await mk({});
  assert.doesNotMatch(plain, /pic-nduo|pic-nfacts/);
  assert.match(plain, /Key Ingredients/);
  const imgOnly = await mk({ ingredients: null, nutrition_facts_image: { url: BLOB, alt: "" } });
  assert.match(imgOnly, /pic-nduo">\s*<figure class="pic-nfacts">[\s\S]*alt="Sample Canister &lt;b&gt; nutrition facts"/); // the tab shows with only the image; alt falls back to the product name
  const off = await mk({ nutrition_facts_image: { url: "https://evil.example.test/a.png", alt: "x" } });
  assert.doesNotMatch(off, /evil\.example|pic-nduo/);
});

test("round 4 Science & Research: one mother card titled Science & Research with the intro and disclaimer, the references as rows inside it", async () => {
  const pub = (n: number) => ({ id: `r${n}`, title: `Sample study ${n}`, year: "2020", authors: "A", journal: "J", study_type: "", scope: "", subject: "", topics: [], summary: "S", findings: "", limitations: "", links: { doi: "", pubmed: "", url: "", document: "" } });
  const research = { summary: "", count: 6, publications: [1, 2, 3, 4, 5, 6].map(pub) };
  const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ research }))] }), "http://www.santetest.com/dashboard/products/sample-canister/?tab=research"), "sample-canister")).text();
  const panel = b.slice(b.indexOf('data-pic-panel="research"'), b.indexOf('data-pic-panel="media"'));
  assert.equal([...panel.matchAll(/<section class="pic-card/g)].length, 1); // one card only
  assert.match(panel, /<section class="pic-card pic-rcard pic-headed"[^>]*><div class="pic-chead"><div class="card-title-wrap"><span class="card-chip"><svg[\s\S]*?<\/span><div><h2 class="card-title" id="pic-rp-h">Science &amp; Research<\/h2><p class="card-sub">Explore published research[^<]*<\/p><\/div><\/div><\/div>[\s\S]*Evidence about an ingredient[\s\S]*<div class="pic-res-list pic-res-rows">[\s\S]*<\/section>/);
  assert.equal([...panel.matchAll(/<article class="pic-res">/g)].length, 6);
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  assert.match(css, /\.pic-rcard \.pic-res \{[^}]*border: 0; border-bottom: 1px solid var\(--pic-line\); border-radius: 0; background: none/);
});

test("round 5: the house card-title band (the Partnership card head) on Science & Research, Media Library and FAQs, with the description line below the title", async () => {
  const faqs = [{ q: "Is it vegan?", a: [{ type: "p", text: "Yes." }], category: "" }];
  const b = await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ faqs }))] }), "http://www.santetest.com/dashboard/products/sample-canister/?tab=faqs"), "sample-canister")).text();
  const panel = b.slice(b.indexOf('data-pic-panel="faqs"'));
  assert.match(panel, /<section class="pic-card pic-headed" aria-labelledby="pic-faq-h"><div class="pic-chead"><div class="card-title-wrap"><span class="card-chip">[\s\S]*?<\/span><div><h2 class="card-title" id="pic-faq-h">Frequently Asked Questions<\/h2><p class="card-sub">Answers to common questions about this product\.<\/p><\/div>/);
  const css = readFileSync(new URL("../public/assets/sante/css/pic-detail.css", import.meta.url), "utf8");
  const pp = readFileSync(new URL("../public/assets/sante/css/pack-partnership.css", import.meta.url), "utf8");
  // the same band as the Partnership's .fn-head: the dark green, white title 16px/700, the chip, the light-green description
  assert.match(pp, /\.phq \.fn-head \{[^}]*background: var\(--g\)/);
  assert.match(css, /\.pic-chead \{[^}]*margin: -20px -20px 14px[^}]*background: var\(--pic-g\)/);
  assert.match(css, /--pic-g: var\(--sante-green-dark,#03572d\)/); // the very token the Partnership's --g is
  assert.match(css, /\.pic-chead \.card-title \{[^}]*color: #fff; font-size: 16px; font-weight: 700/);
  assert.match(css, /\.pic-chead \.card-sub \{[^}]*color: var\(--sante-green-on-dark,#d6ebdd\); font-size: 13\.5px/);
});
