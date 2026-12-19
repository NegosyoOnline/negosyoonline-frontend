/* AFFILIATE-MENU (Coach Ed, 2026-12-20, AFFILIATE-MENU-PRODUCTS-ACADEMY; AFFILIATE-MENU-FIX-1): a legacy affiliate opens Products (Product Information, ordering in the Shop) and Partnership (the rank hero with an Upgrade call;
   the full menu, every item but Academy disabled); every other member-only page still sends them Home. Owner, member and distributor menus are unchanged. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";

import { addressGet } from "../src/lib/address-flow.ts";
import { articlePage, productsPage } from "../src/lib/education-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { picDetailPage, picModulePage } from "../src/lib/pic-detail-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { referralLinksPage } from "../src/lib/referral-links-flow.ts";
import { lessonPage } from "../src/lib/training-flow.ts";
import { smsPage } from "../src/lib/sms-flow.ts";
import { bottomItems, menuSections } from "../src/views/sante/member.ts";
import { PROMO_HREF } from "../src/views/sante/affiliate-home.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: string[] = [];
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push(route);
    const next = (replies[route] ?? []).shift();
    return Promise.resolve(next ? Response.json(next.body, { status: next.status }) : Response.json({ error: { code: "affiliate_not_allowed", message: "This is not available for your account." } }, { status: 403 }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>, url: string): Dash => ({
  site: SITE, now: new Date("2026-12-20T00:00:00Z"), appUrl: "",
  call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
});
const ok = (body: unknown): Reply => ({ status: 200, body });
const me = (extra: Record<string, unknown>) => ok({ member: { id: "m1", full_name: "Lorna Reyes", email: "l@x.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, ...extra } });
const AFFILIATE = () => me({ membership_type: "affiliate", capabilities: { sms_marketing: false, affiliate: true, store_owner: false } });
const U = "http://www.santetest.com/dashboard/";

const COURSE = { id: "crs_1", slug: "biz", title: "How the business works", description: "Start here.", image_url: null, order: 1, coming_soon: false, always_open: false, completed_lessons: 1, total_lessons: 2, percent: 50, module_count: 1 };
const DETAIL = { ...COURSE, modules: [{ id: "m1", title: "Basics", order: 1, module_number: 1, completed_lessons: 1, total_lessons: 2, lessons: [{ id: "les_1", title: "One", duration: "5:00", image_url: null, completed: true, locked: false }, { id: "les_2", title: "Two", duration: "5:00", image_url: null, completed: false, locked: false }] }], next_lesson: { id: "les_2", title: "Two" } };
const CATALOG = { categories: [{ slug: "all", name: "All Products", icon: "leaf", count: 1 }], selected: "all", banner: null, products: [{ slug: "canister", name: "Sample canister", variant_label: "", packaging: "200g", short_description: "About it", image: null, badge: null, category: "barley", is_sample: false }], total: 1 };

test("the affiliate's bars are Home, Products, Partnership, Shop; owner, member and distributor bars are unchanged (no Orders for anyone)", () => {
  const four = ["home", "products", "partnership", "shop"];
  assert.deepEqual(menuSections(false, true).map((s) => s.key), four);
  assert.deepEqual(bottomItems(false, true).map((s) => s.key), four);
  assert.deepEqual(menuSections(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(menuSections(true).map((s) => s.key), ["home", "products", "partnership", "command-center"]);
  assert.deepEqual(bottomItems(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(bottomItems(true).map((s) => s.key), ["home", "products", "partnership", "command-center"]);
});

test("an affiliate reaches Products: the catalog opens with no redirect and Products is the active menu item", async () => {
  const f = fake({ "member/me": [AFFILIATE()], "member/pic/catalog": [ok(CATALOG)] });
  const r = await picCatalogPage(dashOf(f, `${U}products/`));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /Sample canister/);
  assert.match(body, /href="\/dashboard\/partnership\/"/);
  assert.doesNotMatch(body, /href="\/dashboard\/shop\/orders\/"/);
});

test("an affiliate reaches the product pages: the old articles, a product, and a distributor module (the backend's 403 shows the not-available page, never a redirect Home)", async () => {
  const art = await productsPage(dashOf(fake({ "member/me": [AFFILIATE()], "member/education/articles": [ok({ articles: [] })] }), `${U}products/`));
  assert.notEqual(art.status, 303);
  const notFound = await articlePage(dashOf(fake({ "member/me": [AFFILIATE()] }), `${U}products/abc/`), "abc");
  assert.notEqual(notFound.headers.get("location"), "/dashboard/?notice=not-allowed");
  const detail = await picDetailPage(dashOf(fake({ "member/me": [AFFILIATE()] }), `${U}products/canister/`), "canister");
  assert.notEqual(detail.headers.get("location"), "/dashboard/?notice=not-allowed");
  const mod = await picModulePage(dashOf(fake({ "member/me": [AFFILIATE()] }), `${U}products/canister/distributor/pricing/`), "canister", "pricing");
  assert.notEqual(mod.headers.get("location"), "/dashboard/?notice=not-allowed");
});

test("an affiliate's Partnership: the rank hero (no current step) with the Upgrade call under it, every menu item present, all disabled except Academy; the hub and the Media Library are never asked", async () => {
  const f = fake({ "member/me": [AFFILIATE()], "member/training/courses": [ok({ courses: [COURSE], resume: null })], "member/training/courses/crs_1": [ok(DETAIL)] });
  const r = await partnershipPage(dashOf(f, `${U}partnership/`));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /data-phq-default="academy"/);
  assert.match(body, /How the business works/);
  assert.match(body, /Rank Milestones/);
  assert.equal((body.match(/class="rr-step future"/g) ?? []).length, 8, "all eight steps are future: an affiliate has no rank");
  assert.doesNotMatch(body, /aria-current="step"|Your rank<|class="rr-step current"/);
  assert.ok(body.includes(`<a class="rank-up-cta" href="${PROMO_HREF}" data-phq="rank-upgrade-cta">Become a Santé member</a>`));
  assert.ok(body.indexOf('data-phq="rank-upgrade"') > body.indexOf('data-rank="member"'), "the call sits under the Member step, inside the hero");
  assert.ok(body.indexOf('data-phq="rank-upgrade"') < body.indexOf('</section>', body.indexOf('data-phq="rank"')), "inside the hero section");
  assert.equal((body.match(/data-phq-tab="/g) ?? []).length, 1, "Academy is the only active item");
  assert.match(body, /data-phq-tab="academy"/);
  const off = [...body.matchAll(/<span class="sec-tab is-disabled"([^>]*)>.*?<span class="sec-lbl">([^<]+)<\/span>(.*?)<\/span><\/span>/g)];
  assert.deepEqual(off.map((m) => m[2]), ["Referral Links", "Prospects", "Contacts", "SMS Marketing", "Media Library"]);
  for (const m of off) {
    assert.match(m[1], /aria-disabled="true"/);
    assert.match(m[1], /tabindex="-1"/);
    assert.doesNotMatch(m[1], /href=/);
    assert.doesNotMatch(m[3], /sec-count/, "no count, so never a fake number");
  }
  assert.doesNotMatch(body, /href="\/dashboard\/partnership\/(referral-links|sms)\/"/);
  for (const gone of [/data-phq-sec="prospects"/, /data-phq-sec="team"/, /data-phq-sec="media"/]) assert.doesNotMatch(body, gone);
  assert.deepEqual(f.calls.filter((c) => c.includes("partnership") || c.includes("media")), []);
});

test("the affiliate's Upgrade call goes to the Membership Pack, or to the Upgrade Sale while it is open", async () => {
  const closed = await (await partnershipPage(dashOf(fake({ "member/me": [AFFILIATE()], "member/training/courses": [ok({ courses: [], resume: null })] }), `${U}partnership/`))).text();
  assert.match(closed, new RegExp(`href="${PROMO_HREF}" data-phq="rank-upgrade-cta"`));
});

test("an affiliate's product page orders in the Shop: one same-tab Shop link, no Santé app buttons, no app note, no Santé shop link; a member's page is unchanged", async () => {
  const product = { slug: "canister", name: "Sample canister", variant_label: "", packaging: "200g", tagline: "", short_description: "", category: { slug: "barley", name: "Barley" }, breadcrumbs: [], gallery: [], highlights: [], advantages: [], quick_facts: [],
    order: { url: null, enabled: false, note: "" }, about: null, health: null, ingredients: null, usage: null, quality: null, research: null, faqs: [], distributor: null, downloads: [], related: [], store_articles: [], media_library: [],
    partner_brand: false, info_only: false, shop_url: "https://partner.mysante.com/shop/premium/product/storefront-sphb02001" };
  const page = async (who: Reply) => {
    const d = dashOf(fake({ "member/me": [who], "member/pic/products/canister": [ok(product)] }), `${U}products/canister/`);
    d.appUrl = { ios: "https://apps.apple.com/ph/app/x/id1", android: "https://play.google.com/store/apps/details?id=x" } as never;
    return (await picDetailPage(d, "canister")).text();
  };
  const aff = await page(AFFILIATE());
  assert.match(aff, /<a class="pic-order" href="\/dashboard\/shop\/">Order in the Shop<\/a>/);
  assert.match(aff, /Order through your TWC Affiliate Shop\./);
  assert.doesNotMatch(aff, /Mobile App|View on Santé shop|pic-shop|partner\.mysante\.com|target="_blank" rel="noopener">Order/);
  const mem = await page(me({ membership_type: "member", capabilities: { sms_marketing: false, affiliate: false, store_owner: false } }));
  assert.match(mem, /Order in the Santé Mobile App/);
  assert.match(mem, /Orders are placed in the Santé Mobile App\./);
  assert.match(mem, /View on Santé shop/);
  assert.doesNotMatch(mem, /Order in the Shop|data-pic-affiliate-order/);
});

test("an affiliate's lesson opens inside the Academy-only frame", async () => {
  const lesson = { id: "les_2", title: "Two", duration: "5:00", description: "Watch.", video_url: "https://www.youtube.com/embed/dQw4w9WgXcQ", image_url: null, completed: false, course: { id: "crs_1", title: "How the business works" }, module: { id: "m1", title: "Basics", module_number: 1 }, previous: null, next: null, resume_seconds: 0 };
  const f = fake({ "member/me": [AFFILIATE()], "member/training/lessons/les_2": [ok(lesson)], "member/training/courses": [ok({ courses: [COURSE], resume: null })] });
  const r = await lessonPage(dashOf(f, `${U}training/lesson/les_2/`), "les_2");
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.equal((body.match(/class="sec-tab active"/g) ?? []).length, 1, "Academy is the one open item");
  assert.equal((body.match(/class="sec-tab is-disabled"/g) ?? []).length, 5, "the other five are disabled");
  assert.match(body, /Rank Milestones/);
  assert.match(body, /data-phq="rank-upgrade-cta"/);
  assert.ok(!f.calls.includes("member/partnership") && !f.calls.includes("member/media"));
});

test("every other member-only page still sends an affiliate Home", async () => {
  for (const [run, url] of [
    [(d: Dash) => addressGet(d), `${U}address/`],
    [(d: Dash) => referralLinksPage(d), `${U}partnership/referral-links/`],
    [(d: Dash) => smsPage(d), `${U}partnership/sms/`],
  ] as const) {
    const r = await run(dashOf(fake({ "member/me": [AFFILIATE()] }), url));
    assert.equal(r.status, 303, url);
    assert.equal(r.headers.get("location"), "/dashboard/?notice=not-allowed", url);
  }
});

test("a member's Partnership keeps every item (unchanged)", async () => {
  const f = fake({ "member/me": [me({ membership_type: "member", capabilities: { sms_marketing: false, affiliate: false, store_owner: false } })], "member/pack": [ok({ pack: null, registration: null })], "member/training/courses": [ok({ courses: [], resume: null })] });
  const body = await (await partnershipPage(dashOf(f, `${U}partnership/`))).text();
  assert.match(body, /Rank Milestones/);
  assert.match(body, /Referral Links/);
  assert.match(body, /data-phq-tab="media"/);
  assert.ok(f.calls.includes("member/partnership"));
});
