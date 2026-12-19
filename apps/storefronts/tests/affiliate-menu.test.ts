/* AFFILIATE-MENU (Coach Ed, 2026-12-20, AFFILIATE-MENU-PRODUCTS-ACADEMY): a legacy affiliate opens Products (Product Information) and Partnership, which for them is Academy only;
   every other member-only page still sends them Home. Owner, member and distributor menus are unchanged. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { purchasesPage } from "../src/lib/dashboard-flow.ts";
import { addressGet } from "../src/lib/address-flow.ts";
import { articlePage, productsPage } from "../src/lib/education-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { picDetailPage, picModulePage } from "../src/lib/pic-detail-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { referralLinksPage } from "../src/lib/referral-links-flow.ts";
import { lessonPage } from "../src/lib/training-flow.ts";
import { smsPage } from "../src/lib/sms-flow.ts";
import { bottomItems, menuSections } from "../src/views/sante/member.ts";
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

test("the affiliate's bars are Home, Products, Partnership, Shop; owner, member and distributor bars are unchanged", () => {
  const four = ["home", "products", "partnership", "shop"];
  assert.deepEqual(menuSections(false, false, true).map((s) => s.key), four);
  assert.deepEqual(bottomItems(false, false, true).map((s) => s.key), four);
  assert.deepEqual(menuSections(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(menuSections(false, true).map((s) => s.key), ["home", "products", "sales", "partnership"]);
  assert.deepEqual(menuSections(true).map((s) => s.key), ["home", "products", "store-orders", "partnership", "command-center"]);
  assert.deepEqual(bottomItems(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(bottomItems(true).map((s) => s.key), ["home", "products", "store-orders", "partnership", "command-center"]);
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

test("an affiliate's Partnership is Academy only: no Rank Milestones, Referral Links, Prospects, Contacts, Media Library or SMS; the hub and the Media Library are never asked", async () => {
  const f = fake({ "member/me": [AFFILIATE()], "member/training/courses": [ok({ courses: [COURSE], resume: null })], "member/training/courses/crs_1": [ok(DETAIL)] });
  const r = await partnershipPage(dashOf(f, `${U}partnership/`));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /data-phq-default="academy"/);
  assert.match(body, /data-phq-tab="academy"/);
  assert.match(body, /How the business works/);
  assert.equal((body.match(/data-phq-tab="/g) ?? []).length, 1, "Academy is the only item of the vertical menu");
  for (const gone of [/Rank Milestones/, /Referral Links/, /data-phq-sec="prospects"/, /data-phq-sec="team"/, /data-phq-sec="media"/, /Media Library/, /SMS Marketing/, /data-phq="rank"/]) assert.doesNotMatch(body, gone);
  assert.ok(!f.calls.includes("member/partnership") && !f.calls.includes("member/media"), `calls: ${f.calls.join(", ")}`);
  assert.deepEqual(f.calls.filter((c) => c.includes("partnership") || c.includes("media")), []);
});

test("an affiliate's lesson opens inside the Academy-only frame", async () => {
  const lesson = { id: "les_2", title: "Two", duration: "5:00", description: "Watch.", video_url: "https://www.youtube.com/embed/dQw4w9WgXcQ", image_url: null, completed: false, course: { id: "crs_1", title: "How the business works" }, module: { id: "m1", title: "Basics", module_number: 1 }, previous: null, next: null, resume_seconds: 0 };
  const f = fake({ "member/me": [AFFILIATE()], "member/training/lessons/les_2": [ok(lesson)], "member/training/courses": [ok({ courses: [COURSE], resume: null })] });
  const r = await lessonPage(dashOf(f, `${U}training/lesson/les_2/`), "les_2");
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.equal((body.match(/class="sec-tab[ "]/g) ?? []).length, 1);
  assert.doesNotMatch(body, /Rank Milestones|Referral Links|Media Library/);
  assert.ok(!f.calls.includes("member/partnership") && !f.calls.includes("member/media"));
});

test("every other member-only page still sends an affiliate Home", async () => {
  for (const [run, url] of [
    [(d: Dash) => purchasesPage(d), `${U}purchases/`],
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
