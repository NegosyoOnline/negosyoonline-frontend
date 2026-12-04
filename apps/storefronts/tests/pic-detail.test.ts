/* The Product Information Center detail pages (ClickUp z8uq9mq1uk, PIC FE-2): the product page, tab hiding and deep link, the official order
   button (enabled and disabled), the Distributor's Corner (hidden for members, 403 handled), the health topic (404) and the sample badge.
   The Django answers are faked with the contract's shapes ("PIC member read API" sections 2 to 5). Sample text carries no health claims. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { picDetailPage, picFilePage, picModulePage, picResearchPage, picTopicPage } from "../src/lib/pic-detail-flow.ts";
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
const PRODUCT = (over: Record<string, unknown> = {}) => ({
  slug: "sample-canister", name: "Sample Canister <b>", variant_label: "With Sample Sweetener", packaging: "200g Canister", tagline: "A sample tagline.", short_description: "A sample description.", is_sample: false,
  category: { slug: "sample-line", name: "Sample Line" },
  breadcrumbs: [{ label: "Products", href_slug: "" }, { label: "Sample Line", href_slug: "sample-line" }, { label: "Sample Canister", href_slug: "sample-canister" }],
  gallery: [{ url: BLOB, alt: "Front", kind: "packaging" }, { url: BLOB2, alt: "Label", kind: "label" }],
  highlights: ["Sample highlight one", "Sample highlight two"],
  quick_facts: [{ label: "Category", value: "Sample Line", icon: "calendar" }, { label: "Packaging", value: "200g Canister", icon: "layers" }],
  order: { url: "https://partner.mysante.com/p/storefront-sphn01005?country=PH", enabled: true, note: "Orders are processed through the official Santé website." },
  about: { blocks: [{ type: "p", text: "Sample about text." }], image: null },
  health: { intro: "", topics: TOPICS },
  ingredients: null, usage: null, quality: null, research: null, faqs: [], distributor: null, downloads: [], related: [], store_articles: [],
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
  assert.equal([...main.matchAll(/class="pic-tick"/g)].length, 2);
  assert.match(main, /Product at a Glance/);
  assert.match(main, /<span>Packaging:<\/span><\/dt><dd>200g Canister<\/dd>/);
  assert.match(main, /About the Product/);
  assert.match(main, /Sample about text\./);
  assert.doesNotMatch(main, NO_RETAIL);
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
  assert.deepEqual(tabIds(body), ["overview", "benefits", "faqs"]);
  assert.doesNotMatch(body, /pic-tab-ingredients|pic-panel-usage|pic-panel-quality|pic-panel-research|pic-panel-distributor/);
  assert.match(body, /<summary>Sample question\?<\/summary>/);
});

test("a sparse product: only Overview, and no empty section cards (no health, research, related, articles)", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ health: null, about: null, quick_facts: [], highlights: [], gallery: [] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.deepEqual(tabIds(body), ["overview"]);
  assert.doesNotMatch(body, /Product at a Glance|About the Product|Health &amp; Wellness|Related Products|Articles from your store|Science &amp; Research Highlights/);
});

test("deep link: ?tab=benefits opens that panel; back to Overview hides it; a hidden or unknown tab falls back to Overview", async () => {
  const mk = async (query: string) => {
    const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
    return (await picDetailPage(dashOf(f, `http://www.santetest.com/dashboard/products/sample-canister/${query}`), "sample-canister")).text();
  };
  const deep = await mk("?tab=benefits");
  assert.equal(panelHidden(deep, "benefits"), false);
  assert.equal(panelHidden(deep, "overview"), true);
  assert.equal(attr(deep, "pic-tab-benefits", "aria-selected"), "true");
  assert.equal(attr(deep, "pic-tab-overview", "aria-selected"), "false");
  assert.equal(attr(deep, "pic-tab-benefits", "tabindex"), "0");
  assert.equal(attr(deep, "pic-tab-overview", "tabindex"), "-1");
  for (const q of ["", "?tab=overview", "?tab=faqs", "?tab=nonsense", "?tab=__proto__"]) {
    const b = await mk(q);
    assert.equal(panelHidden(b, "overview"), false, q);
    assert.equal(panelHidden(b, "benefits"), true, q);
  }
  // ARIA wiring: every tab controls a panel that is labelled by it
  assert.match(deep, /role="tablist" aria-label="Product information"/);
  assert.match(deep, /id="pic-tab-benefits"[^>]*aria-controls="pic-panel-benefits"/);
  assert.match(deep, /role="tabpanel" id="pic-panel-benefits" aria-labelledby="pic-tab-benefits"/);
  // without script the tab is a link to ?tab=
  assert.match(deep, /href="\?tab=benefits"/);
});

test("Health & Wellness: Overview shows the first six topics and View All; the tab shows all; Learn More opens the topic in the product's context", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT())] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  const overview = body.slice(body.indexOf('data-pic-panel="overview"'), body.indexOf('data-pic-panel="benefits"'));
  const tab = body.slice(body.indexOf('data-pic-panel="benefits"'));
  assert.equal([...overview.matchAll(/class="pic-topic"/g)].length, 6);
  assert.match(overview, /View All Health Topics/);
  assert.equal([...tab.matchAll(/class="pic-topic"/g)].length, 7);
  assert.match(overview, /href="\/dashboard\/products\/sample-canister\/wellness\/topic-a\/"/);
  assert.match(overview, /Explore the nutritional properties of this product/); // the default supporting text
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

test("the order address is accepted only on https partner.mysante.com without userinfo, port, ref= or cart=; anything else is the disabled state", async () => {
  for (const bad of ["http://partner.mysante.com/x", "https://partner.mysante.com.evil.test/x", "https://evil.test/?u=partner.mysante.com", "https://user@partner.mysante.com/x", "https://partner.mysante.com:8443/x", "https://partner.mysante.com/x?ref=abc", "https://partner.mysante.com/x?cart=1", "https://www.mysante.com/x"]) {
    const body = mainOf(await (await picDetailPage(dashOf(fake({ ...base(), [P]: [ok(PRODUCT({ order: { url: bad, enabled: true, note: "" } }))] })), "sample-canister")).text());
    assert.match(body, /<button type="button" class="pic-order" disabled/, bad);
    assert.doesNotMatch(body, /class="pic-order" href/, bad);
    assert.match(body, /Ordering link coming soon/, bad);
  }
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
  assert.match(some, /<dialog class="pic-dialog" data-pic-dialog/);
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

test("Distributor's Corner for a distributor: a tab and the Overview preview with a tile for each module the answer lists", async () => {
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ distributor: { tiles: ["qa", "claims"] } }))] });
  const body = await (await picDetailPage(dashOf(f, "http://www.santetest.com/dashboard/products/sample-canister/?tab=distributor"), "sample-canister")).text();
  assert.ok(tabIds(body).includes("distributor"));
  assert.equal(panelHidden(body, "distributor"), false);
  assert.match(body, /href="\/dashboard\/products\/sample-canister\/distributor\/qa\/"[^>]*>[^]*?Customer Q&amp;A/);
  assert.match(body, /href="\/dashboard\/products\/sample-canister\/distributor\/claims\/"/);
  assert.doesNotMatch(body, /distributor\/guide\/|distributor\/marketing\//);
});

test("Science & Research and Related Products and store articles appear in Overview only when present; the research tab marks the evidence scope", async () => {
  const research = { summary: "Sample summary of records.", count: 12, publications: [{ id: "r1", title: "Sample study", year: "2020", authors: "A. Author", journal: "Sample Journal", study_type: "RCT", scope: "ingredient", subject: "an ingredient", topics: ["Sample Topic A"], summary: "Sample plain summary", findings: "Sample findings", limitations: "Sample limits", links: { doi: "10.1000/sample", pubmed: "123456", url: "javascript:1", document: "" } }] };
  const f = fake({ ...base(), [P]: [ok(PRODUCT({ research, related: [{ slug: "sample-10s", name: "Sample 10's", variant_label: "With Sample", packaging: "10 sachets", image: null }], store_articles: [{ id: "part_1", title: "Store piece", summary: "", cover_url: "" }] }))] });
  const body = await (await picDetailPage(dashOf(f), "sample-canister")).text();
  assert.match(body, /Science &amp; Research Highlights/);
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

test("the health topic page: a distributor sees the talking guide with Copy Response and the claims to avoid", async () => {
  const f = fake({ ...base(), [`${P}/topics/topic-a`]: [ok(TOPIC({ talking_guide: [{ q: "Sample question?", a: "Sample approved response." }], claims_to_avoid: ["Sample claim to avoid"] }))] });
  const body = mainOf(await (await picTopicPage(dashOf(f), "sample-canister", "topic-a")).text());
  assert.match(body, /Distributor&#x27;s talking guide/);
  assert.match(body, /data-pic-copy-src>Sample approved response\.<\/p>/);
  assert.match(body, /data-pic-copy>/);
  assert.match(body, /Claims to avoid/);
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
