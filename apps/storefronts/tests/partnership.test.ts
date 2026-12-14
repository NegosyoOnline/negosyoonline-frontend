/* The member Partnership page, Partner HQ (ClickUp z8uq9mn1wm): the rank ladder, the zero and empty states while the hub route is
   not built (404), the data states, the SMS Marketing tab (Distributor only), the Settings shell (no token fields), the Training
   and Media tabs, site isolation, and the sign-out and rejected-order paths. The Django answers are faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { partnershipPage, canSmsMarketing, memberRank, linkHost } from "../src/lib/partnership-flow.ts";
import { canLegacyDistributor } from "../src/lib/django.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { academyCount, referralLinksContent, partnershipContent, partnershipMenu, EMPTY_FRAME } from "../src/views/sante/partnership.ts";
import { NO_FILTERS } from "../src/views/sante/media.ts";
import { EMPTY_HUB, RANKS, rankState, referralLink, stageOf, type Hub } from "../src/views/sante/partnership-config.ts";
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
function dashOf(f: ReturnType<typeof fake>, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: "",
    call: { request: new Request("http://www.santetest.com/dashboard/partnership/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number): Reply => ({ status, body: { error: { code: "x", message: "x" } } });
const MEMBER = { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true };
const ME = (extra: Record<string, unknown> = {}) => ok({ member: { ...MEMBER, ...extra } });
const FREE = ok({ pack: null, registration: null });
const COURSE = (over: Record<string, unknown> = {}) => ({ id: "crs_1", slug: "app", title: "How to use the <App>", description: "", image_url: null, coming_soon: false, completed_lessons: 4, total_lessons: 4, percent: 100, module_count: 1, ...over });
const COURSES = ok({ courses: [COURSE(), COURSE({ id: "crs_2", title: "Ways to Earn", percent: 50, completed_lessons: 2 }), COURSE({ id: "crs_3", title: "Soon", coming_soon: true, total_lessons: 0, percent: 0, completed_lessons: 0 })], resume: null });
const NO_COURSES = ok({ courses: [], resume: null });
const BLOB = "https://abc123.public.blob.vercel-storage.com/media/a.png";
const ASSET = { id: "ast_1", title: "Promo <one>", asset_type: "image", category: "promo", category_label: "Promo", product_category: "barley", product_category_label: "Barley", crop_ratio: "", caption: "Hi", file_url: BLOB, thumb_url: BLOB, poster_url: "", width: 10, height: 10, file_size: 1, duration_seconds: 0, published_at: "2026-11-01T00:00:00Z", is_new: false };
const MEDIA = ok({ items: [ASSET], count: 7, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } });
const NO_MEDIA = ok({ items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } });
const HUB: Hub = {
  referral_link: "https://www.santebarleyph.com/funnel/upgrade-sale/?ref=juan", referral_username: "juan",
  prospects: [{ id: "p1", name: "Ana <b>Reyes</b>", source: "Messenger", video_percent: 80, stage: "done_watching", last_activity: "2026-11-30T05:00:00Z", mobile: "09171231234" }, { id: "p2", name: "Ben Cruz", source: "", video_percent: 0, stage: "landing_page", last_activity: "", mobile: "" }],
  team: [{ id: "t1", name: "Cara Lim", type: "distributor", joined: "2026-11-20T00:00:00Z" }, { id: "t2", name: "Dan Ong", type: "member", joined: "2026-11-21T00:00:00Z" }],
};
const LABELLED = (hub: Hub) => partnershipContent({ hub, rank: null, academy: { state: "ok", courses: [] }, media: { state: "ok", total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] }, sms: false }).value;
const LROW = (id: string, completed: boolean, locked = false) => ({ id, title: `Lesson ${id}`, duration: "5:00", image_url: "", completed, locked });
const DETAIL = (id: string, over: Record<string, unknown>) => ok({ ...COURSE({ id }), modules: [{ id: `m_${id}`, title: "Module 1", module_number: 1, completed_lessons: 0, total_lessons: 2, lessons: [LROW(`${id}_a`, false), LROW(`${id}_b`, false, true)] }], next_lesson: null, ...over });
const base = (extra: Record<string, unknown> = {}, courses: Reply = COURSES, media: Reply = MEDIA) =>
  ({ "member/me": [ME(extra)], "member/pack": [FREE], "member/training/courses": [courses], "member/media": [media],
    "member/training/courses/crs_1": [DETAIL("crs_1", { modules: [{ id: "m1", title: "M", module_number: 1, completed_lessons: 2, total_lessons: 2, lessons: [LROW("les_1", true), LROW("les_2", true)] }] })],
    "member/training/courses/crs_2": [DETAIL("crs_2", { modules: [{ id: "m2", title: "M", module_number: 1, completed_lessons: 1, total_lessons: 3, lessons: [LROW("les_5", true), LROW("les_7", false), LROW("les_8", false, true)] }], next_lesson: { id: "les_7", title: "Daily routine" } })] });
const text = (r: Response) => r.text();

test("the eight milestones, in order: Member, Distributor, Director, Senior Director, Executive Director, Gold ED, Platinum ED, Diamond ED", () => {
  assert.deepEqual(RANKS.map((r) => r.label), ["Member", "Distributor", "Director", "Senior Director", "Executive Director", "Gold ED", "Platinum ED", "Diamond ED"]);
  assert.deepEqual(RANKS.map((r) => r.slug), ["member", "distributor", "director", "senior_director", "executive_director", "gold_ed", "platinum_ed", "diamond_ed"]);
});

test("ladder states: none greys all eight and says Not ranked yet; first, middle and top rank check the lower ones and fill their own; an unknown value is none", () => {
  const states = (v: unknown) => rankState(v).steps.map((t) => t.state);
  assert.deepEqual(states(null), Array(8).fill("future"));
  assert.equal(rankState(null).label, "Not ranked yet");
  assert.deepEqual(states("member"), ["current", "future", "future", "future", "future", "future", "future", "future"]);
  assert.deepEqual(states("distributor"), ["done", "current", "future", "future", "future", "future", "future", "future"]);
  assert.deepEqual(states("director"), ["done", "done", "current", "future", "future", "future", "future", "future"]);
  assert.deepEqual(states("executive_director"), ["done", "done", "done", "done", "current", "future", "future", "future"]);
  assert.deepEqual(states("diamond_ed"), ["done", "done", "done", "done", "done", "done", "done", "current"]);
  assert.equal(rankState("diamond_ed").label, "Diamond ED");
  for (const bad of ["Warrior", "legend", "", 3, {}, undefined]) { assert.equal(rankState(bad).slug, null); assert.deepEqual(states(bad), Array(8).fill("future")); }
  assert.equal(memberRank({ rank: "gold_ed" }), "gold_ed");
  for (const bad of [null, {}, { rank: "elite" }, { rank: 5 }, "x"]) assert.equal(memberRank(bad), null);
  // a distributor with no (or an unknown) rank is at the Distributor milestone; a plain Santé member is at Member (the first milestone); a real rank wins
  for (const d of [{ membership_type: "distributor" }, { membership_type: "distributor", rank: null }, { membership_type: "distributor", rank: "elite" }]) assert.equal(memberRank(d), "distributor");
  assert.equal(memberRank({ membership_type: "member" }), "member");
  assert.equal(memberRank({ membership_type: "other" }), null);
  assert.equal(memberRank({ membership_type: "distributor", rank: "gold_ed" }), "gold_ed");
});

test("the hero: no rank says Not ranked yet with eight greyed steps; a rank says its name with one \"Your rank\"; no counts, rings, bars, thresholds or Warrior..Legend", async () => {
  const none = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(none, /data-phq="settings-rank">Not ranked yet</); // the rank is in Settings and on the rail only (ClickUp z8uq9mq94d)
  assert.doesNotMatch(none, /data-phq="rank-name"|rank-eyebrow|rank-badge/);
  assert.equal((none.match(/class="rr-step future"/g) ?? []).length, 8);
  assert.doesNotMatch(none, /Your rank/);
  const ed = await text(await partnershipPage(dashOf(fake(base({ rank: "executive_director" })))));
  assert.match(ed, /data-phq="settings-rank">Executive Director</);
  assert.equal((ed.match(/Your rank</g) ?? []).length, 1);
  assert.match(ed, /class="rr-step done"[^>]*data-rank="member"/);
  assert.match(ed, /class="rr-step done"[^>]*data-rank="director"/);
  assert.equal((ed.match(/class="rr-step done"/g) ?? []).length, 4); // every achieved milestone, not only the current one
  assert.match(ed, /class="rr-step current"[^>]*data-rank="executive_director"/);
  assert.match(ed, /class="rr-step future"[^>]*data-rank="gold_ed"/);
  const unknown = await text(await partnershipPage(dashOf(fake(base({ rank: "legend" })))));
  assert.match(unknown, /Not ranked yet/);
  for (const h of [none, ed]) {
    assert.doesNotMatch(h, /Warrior|Elite|Master|Grandmaster|Legend|Partners? ·|to Elite|rank-ring|rr-req|rank-bar|\d+ \/ \d+/);
    assert.doesNotMatch(h, /commission|payout|earning/i);
  }
});

test("no hub answer (404 from the backend): the page renders the zero and empty states: no rank, no link, Copy disabled, no prospects, no team", async () => {
  const f = fake({ ...base(), "member/partnership": [err(404)] });
  const r = await partnershipPage(dashOf(f));
  assert.equal(r.status, 200);
  assert.equal(f.calls.filter((c) => c.path === "member/partnership").length, 1);
  const h = await text(r);
  assert.doesNotMatch(h, /Partnership Program|Partner HQ|ph-title|ph-eyebrow|ph-label|Grow your team/); // the whole header block is gone (PARTNER-HQ-FIX-1)
  assert.match(h, /<title>Partnership[^<]*<\/title>/);
  assert.ok(h.indexOf('data-phq="rank"') < h.indexOf("sec-tabs"));
  assert.match(h, /Not ranked yet/);
  assert.match(h, /Your referral link is coming soon\./);
  assert.doesNotMatch(h, /ref-copy|ref-bar/);
  assert.match(h, /No prospects yet/);
  assert.match(h, /No team members yet/);
  assert.doesNotMatch(h, /TWC/);
  assert.match(h, /data-md-page="partnership"/);
  assert.match(h, /css\/pack-partnership\.css/);
  assert.match(h, /js\/pack-partnership\.js/);
});

test("the empty states render from EMPTY_HUB: Prospects and My Team with count 0, stage chips and search kept", () => {
  const h = LABELLED(EMPTY_HUB);
  assert.match(h, /Prospects<\/span> <span class="sec-count tnum">0<\/span>/);
  assert.match(h, /Contacts<\/span> <span class="sec-count tnum">0<\/span>/);
  assert.match(h, /No prospects yet/);
  assert.match(h, /No team members yet/);
  assert.match(h, /data-phq-search="prospects"/);
  assert.match(h, /data-phq-search="team"/);
  assert.equal((h.match(/data-phq-chips="prospects"[\s\S]*?<\/div>/)?.[0].match(/<button/g) ?? []).length, 6); // All + the five stages
});

test("the five tabs show their counts, and Media Library the count from the member's own media", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  for (const label of ["Prospects", "Contacts", "Academy", "Media Library", "Settings"]) assert.match(h, new RegExp(`data-phq-tab="[a-z]+"[^>]*>[\\s\\S]*?${label}`));
  assert.match(h, /Academy<\/span> <span class="sec-count tnum">1\/3<\/span>/);
  assert.match(h, /Media Library<\/span> <span class="sec-count tnum">7<\/span>/);
});

test("populated hub (what a later backend feeds): link with Copy, prospects and team rows, every value escaped, every stage chip", async () => {
  const h = LABELLED(HUB);
  assert.match(h, /data-phq-copy="https:\/\/www\.santebarleyph\.com\/funnel\/upgrade-sale\/\?ref=juan"/);
  assert.match(h, /santebarleyph\.com\/funnel\/upgrade-sale\/\?ref=juan<\/span>/);
  assert.match(h, /Ana &lt;b&gt;Reyes&lt;\/b&gt;/);
  assert.doesNotMatch(h, /<b>Reyes/);
  assert.match(h, /Done Watching/);
  assert.match(h, /data-stage="landing_page"[^>]*data-text="ben cruz /);
  assert.match(h, /Cara Lim/);
  assert.match(h, /Distributor/);
  assert.doesNotMatch(h, /No prospects yet/);
  assert.doesNotMatch(h, /No team members yet/);
  for (const s of ["Landing Page", "Start Watching", "Done Watching", "Add to Cart", "Checked Out"]) assert.match(h, new RegExp(`data-stage="[a-z_]+">${s}<`));
  for (const s of ["New Lead", "Account Setup", "Activated"]) assert.doesNotMatch(h.slice(h.indexOf('data-phq-chips="prospects"'), h.indexOf('data-phq-chips="team"')), new RegExp(s));
});

test("SMS Marketing: hidden for a Member, shown (linking /dashboard/partnership/sms/, inside the frame) for a Distributor", async () => {
  const member = await text(await partnershipPage(dashOf(fake(base()))));
  assert.doesNotMatch(member, /SMS Marketing/);
  assert.doesNotMatch(member, /\/dashboard\/(partnership\/)?sms\//);
  const off = await text(await partnershipPage(dashOf(fake(base({ capabilities: { sms_marketing: false } })))));
  assert.doesNotMatch(off, /SMS Marketing/);
  const dist = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor", capabilities: { sms_marketing: true } })))));
  assert.match(dist, /<a class="sec-tab" href="\/dashboard\/partnership\/sms\/" data-phq="sms-tab">[\s\S]*?SMS Marketing/);
});

test("canSmsMarketing reads only capabilities.sms_marketing === true", () => {
  assert.equal(canSmsMarketing({ capabilities: { sms_marketing: true } }), true);
  for (const v of [null, undefined, {}, { capabilities: null }, { capabilities: {} }, { capabilities: { sms_marketing: "true" } }, { capabilities: { sms_marketing: 1 } }, { membership_type: "distributor" }, "x"]) assert.equal(canSmsMarketing(v), false);
});

test("Settings is a shell with the referral username and link, and no token, password or chatbot fields", async () => {
  const h = LABELLED(HUB);
  const settings = h.slice(h.indexOf('id="phq-sec-settings"')); /* the last section of the frame (the toast pill that ended it is gone) */
  assert.match(settings, /Referral username/);
  assert.match(settings, />juan</);
  assert.match(settings, /Referral link/);
  assert.doesNotMatch(settings, /<input/i);
  assert.doesNotMatch(h, /type="password"/);
  assert.doesNotMatch(h, /botcake|pancake|chatbot|auth.?token/i);
  const none = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(none.slice(none.indexOf('id="phq-sec-settings"')), /Coming soon/);
});

test("no earnings, commission or payout display", async () => {
  const h = LABELLED(HUB) + (await text(await partnershipPage(dashOf(fake(base())))));
  assert.doesNotMatch(h, /commission|payout|earning|₱/i);
});

test("Academy (TWCinc _section_academy): tab and card say Academy; the ring, Next course and Continue Course go straight to the next unfinished lesson; cards go to lessons, never the module list or the Training pages", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.doesNotMatch(h, /Partner Academy|Open Training/);
  assert.match(h, /<div class="card-title">Academy<\/div>/);
  assert.match(h, /1 of 3 Courses Complete[\s\S]*?Next: Ways to Earn/);
  assert.match(h, /acad-cta" href="\/dashboard\/training\/lesson\/les_7\/\?c=crs_2"[^>]*>[\s\S]*?Continue Course/);
  assert.match(h, /data-course="crs_1"[\s\S]*?Completed[\s\S]*?100%[\s\S]*?href="\/dashboard\/training\/lesson\/les_1\/\?c=crs_1"[^>]*>Review/);
  assert.match(h, /data-course="crs_2"[\s\S]*?In progress[\s\S]*?Lesson 3 of 4[\s\S]*?href="\/dashboard\/training\/lesson\/les_7\/\?c=crs_2"[^>]*>Continue/);
  assert.match(h, /data-course="crs_3"[\s\S]*?Coming Soon[\s\S]*?Coming soon<\/span>/);
  assert.doesNotMatch(h.slice(h.indexOf('data-course="crs_3"'), h.indexOf('id="phq-sec-media"')), /<a /);
  assert.match(h, /How to use the &lt;App&gt;/);
  const academy = h.slice(h.indexOf('id="phq-sec-academy"'), h.indexOf('id="phq-sec-media"'));
  assert.doesNotMatch(academy, /href="\/dashboard\/training\/(crs_\d|")/);
  assert.deepEqual(academyCount([{ coming_soon: false, total_lessons: 2, percent: 100 }, { coming_soon: true, total_lessons: 0, percent: 0 }] as never), { done: 1, total: 2 });
  const none = await text(await partnershipPage(dashOf(fake(base({}, NO_COURSES)))));
  assert.match(none, /No courses yet/);
});

test("the course detail is read per open course, for the signed-in member's own site only; a failed detail read falls back to the course address (which redirects to a lesson)", async () => {
  const f = fake({ ...base(), "member/training/courses/crs_2": [err(500)] });
  const h = await text(await partnershipPage(dashOf(f)));
  assert.deepEqual(f.calls.filter((c) => c.path.startsWith("member/training/courses/")).map((c) => c.path).sort(), ["member/training/courses/crs_1", "member/training/courses/crs_2"]);
  for (const c of f.calls.filter((c) => c.path.startsWith("member/training/courses/"))) assert.deepEqual(Object.keys(c.body).sort(), ["host", "token"]);
  assert.match(h, /href="\/dashboard\/training\/crs_2\/"/);
});

test("Media Library tab is the full library (escaped, public store only): cards with Copy and Download, filters, no strip, no link to the old page", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(h, /<div id="phq-sec-media" class="phq-sec" data-phq-sec="media" hidden>\s*<section class="phq-card phq-store">[^]*?<div class="ml-page" data-ml-page>/);
  assert.match(h, /<h3 class="ml-name">Promo &lt;one&gt;<\/h3>/);
  assert.match(h, /data-ml-copy data-caption="Hi"/);
  assert.match(h, /\?download=1"/);
  assert.match(h, /name="product_category" aria-label="Product category" data-pk-select/);
  assert.match(h, /data-phq-tab="media">[^]*?<span class="sec-count tnum">7<\/span>/);
  assert.match(h, /css\/pack-media\.css\?v=[0-9a-f]{8}/);
  assert.match(h, /js\/pack-media\.js\?v=[0-9a-f]{8}/);
  assert.doesNotMatch(h, /media-strip|media-tile|media-foot|Open the Media Library|\/dashboard\/media\//);
  const none = await text(await partnershipPage(dashOf(fake(base({}, COURSES, NO_MEDIA)))));
  assert.match(none, /No media yet/);
});

test("a failed Training or Media read only empties its own tab; the page still draws", async () => {
  const f = fake(base({}, { status: 503, body: {} }, { status: 500, body: {} }));
  const r = await partnershipPage(dashOf(f));
  assert.equal(r.status, 200);
  const h = await text(r);
  assert.match(h, /Your courses could not load/);
  assert.match(h, /The Media Library could not load/);
  assert.match(h, /data-phq="rank"/);
});

test("every read is for the signed-in member's own site: host and token travel on each call, nothing else", async () => {
  const f = fake(base());
  await partnershipPage(dashOf(f));
  for (const c of f.calls.filter((c) => ["member/training/courses", "member/media"].includes(c.path))) {
    assert.equal(c.body.host, "demo.negosyotest.com");
    assert.equal(c.body.token, TOKEN);
  }
});

test("signed out goes to the store home; a dead session on a Training read clears the cookie; a rejected order goes to My Purchases", async () => {
  const noToken = await partnershipPage(dashOf(fake({}), ""));
  assert.equal(noToken.status, 303);
  assert.equal(new URL(noToken.headers.get("location") ?? "", "http://x").pathname, "/");
  const dead = await partnershipPage(dashOf(fake(base({}, err(401)))));
  assert.equal(new URL(dead.headers.get("location") ?? "", "http://x").pathname, "/");
  const locked = await partnershipPage(dashOf(fake({
    "member/me": [ME()],
    "member/pack": [ok({ pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Needs attention", method_label: "Bank transfer", price_centavos: 100, tone: "att", benefits_off: true, proofs: [], lock: { reason_label: "x", other_text: "", resubmitted: false, accounts: [] } }, registration: null })],
  })));
  assert.equal(new URL(locked.headers.get("location") ?? "", "http://x").pathname, "/dashboard/purchases/");
});

test("the route and its assets exist, the script writes no HTML, and the CSS has no gold focus", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const route = readFileSync(path.join(root, "src/app/dashboard/partnership/route.ts"), "utf8");
  assert.match(route, /partnershipPage/);
  const js = readFileSync(path.join(root, "public/assets/sante/js/pack-partnership.js"), "utf8");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write|eval\(/);
  const css = readFileSync(path.join(root, "public/assets/sante/css/pack-partnership.css"), "utf8");
  assert.match(css, /outline: 2px solid var\(--pk-focus,#03572d\)/);
  assert.doesNotMatch(css, /:focus[^{]*\{[^}]*#6C8CFF/i); // K6: no blue focus
  assert.doesNotMatch(css, /#(?:C9A227|E1C341|E4C96A|FFD700|D4AF37)/i);
  assert.match(css, /html\[data-theme="dark"\]/);
});

test("Member and Distributor see the same page; the Distributor adds only the SMS Marketing tab", async () => {
  /* and, since DIST-CONTACTS-IN-MY-TEAM, their own contacts screen is their whole My Team (one card, its sheet and its scripts, DIST-MY-TEAM-ONE-TABLE), so the My Team body and its menu count are left out of the comparison */
  const strip = (h: string) => h.replace(/<div id="phq-sec-team"[\s\S]*?(?=<div id="phq-sec-academy")/, "").replace(/(Contacts<\/span>) <span class="sec-count tnum">\d+<\/span>/, "$1").replace(/<(?:script|link)[^>]*(?:owner-dash|phone-box|contact-editor|store-contacts|pack-sms-base)[^>]*>(?:<\/script>)?/g, "").replace(/<a class="sec-tab" href="\/dashboard\/partnership\/sms\/"[\s\S]*?<\/a>/, "").replace(/<section class="phq-card rank-hero"[\s\S]*?<\/section>/, "").replace(/<div><dt>Membership<\/dt>[\s\S]*?<\/div>\s*<div><dt>Current rank<\/dt>[\s\S]*?<\/div>/, ""); // the hero differs by design: a distributor is at the Distributor milestone
  const m = await text(await partnershipPage(dashOf(fake(base({ membership_type: "member" })))));
  const d = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor", capabilities: { sms_marketing: true } })))));
  assert.equal(strip(m).replace(/\s+/g, " "), strip(d).replace(/\s+/g, " "));
});

test("phone: the menu sits above the body as a compact two-column list (no tab row to scroll), 44 px targets, one course per row, no sideways page scroll, no gold", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const css = readFileSync(path.join(root, "public/assets/sante/css/pack-partnership.css"), "utf8");
  const phone = css.slice(css.indexOf("/* tablet and phone"));
  assert.match(phone, /@media \(max-width: 899px\) \{\s*\.phq \.phq-cols \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(phone, /\.phq \.sec-tabs \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(phone, /\.phq \.sec-tab \{[^}]*min-height: 48px/);
  assert.doesNotMatch(css, /overflow-x: auto;[^}]*\}\s*\.phq \.sec-tabs\.more/); // no sideways tab row any more
  assert.match(css, /\.phq \.phq-cols \{ display: grid; grid-template-columns: 232px minmax\(0, 1fr\)/); // desktop: column 1 the menu, column 2 the body
  assert.match(css, /@media \(max-width: 560px\) \{ \.phq \.course-grid \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.rank-rail \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/); // phone: rows of four, the connector line per row
  assert.match(css, /\.rr-step:nth-child\(4n\+1\)::before \{ display: none; \}/);
  assert.match(css, /\.rr-step::before \{ content: ""/); // the TWCinc connector line
  assert.match(css, /twcinc\/app\/partnership\/templates\/partnership\/partials\/_rank_hero\.html/);
  const js = readFileSync(path.join(root, "public/assets/sante/js/pack-partnership.js"), "utf8");
  assert.match(js, /hashchange/); // #academy opens the Academy tab on load and on change
  assert.doesNotMatch(js, /(?<!input\.)scrollLeft/);
});

test("Partnership is in the top bar and the phone bar, and highlighted on its own page", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(h, /<a href="\/dashboard\/partnership\/referral-links\/" aria-current="page">Partnership<\/a>/); // REFLINKS-DEFAULT-LANDING: the nav leads to Referral Links
  assert.match(h, /<a class="mbn-item is-active" href="\/dashboard\/partnership\/referral-links\/" aria-current="page">/);
});


/* ---- referral tracking (ClickUp z8uq9mnv7f, parent z8uq9mnumq) ------------------------------------------------ */
const HUB_ANSWER = (over: Record<string, unknown> = {}) => ok({
  referral_username: "ana.reyes",
  prospects: [
    { id: "p1", name: "Ben C.", source: "Facebook", video_percent: 75, stage: "added_to_cart", last_activity: "2026-11-30T05:00:00Z", mobile: "09171234321" },
    { id: "p2", name: "Visitor", source: "", video_percent: 0, stage: "landing_page", last_activity: "2026-11-29T05:00:00Z", mobile: "" },
    { id: "p3", name: "Cara L.", source: "", video_percent: 100, stage: "checked_out", last_activity: "", mobile: "09179879876" },
    { id: "p4", name: "Odd S.", source: "", video_percent: 20, stage: "something_new", last_activity: "", mobile: "" },
  ],
  team: [{ id: "t1", name: "Dan O.", type: "member", joined: "2026-11-21T00:00:00Z" }, { id: "t2", name: "Eve T.", type: "distributor", joined: "2026-11-22T00:00:00Z" }],
  ...over,
});
const withHub = (reply: Reply) => fake({ ...base(), "member/partnership": [reply] });

test("referral link: https://<request host>/funnel/upgrade-sale/?ref=<username>, encoded; empty username or host gives no link", () => {
  assert.equal(referralLink("www.santetest.com", "ana.reyes"), "https://www.santetest.com/funnel/upgrade-sale/?ref=ana.reyes");
  assert.equal(referralLink("shop.example.test", "a b&c=d/é"), "https://shop.example.test/funnel/upgrade-sale/?ref=a%20b%26c%3Dd%2F%C3%A9");
  assert.equal(referralLink("www.santetest.com", ""), "");
  assert.equal(referralLink("www.santetest.com", "   "), "");
  assert.equal(referralLink("", "ana"), "");
});

test("the page asks the backend once with the member's host and token, and draws the link from the request host", async () => {
  const f = withHub(HUB_ANSWER());
  const h = await text(await partnershipPage(dashOf(f)));
  const call = f.calls.filter((c) => c.path === "member/partnership");
  assert.equal(call.length, 1);
  assert.deepEqual(call[0].body, { host: "demo.negosyotest.com", token: TOKEN });
  assert.match(h, /data-phq-copy="https:\/\/www\.santetest\.com\/funnel\/upgrade-sale\/\?ref=ana\.reyes"/);
  assert.doesNotMatch(h, /Your referral link is coming soon/);
  assert.doesNotMatch(h, /ref-copy|ref-bar/);
  const settings = h.slice(h.indexOf('id="phq-sec-settings"'));
  assert.match(settings, /Referral username[\s\S]*?>ana\.reyes</);
});

test("an empty username keeps the coming-soon link and a disabled Copy, while the lists still show", async () => {
  const h = await text(await partnershipPage(dashOf(withHub(HUB_ANSWER({ referral_username: "" })))));
  assert.match(h, /Your referral link is coming soon\./);
  assert.doesNotMatch(h, /ref-copy|ref-bar/);
  assert.match(h.slice(h.indexOf('id="phq-sec-settings"')), /Coming soon/);
  assert.match(h, /Ben C\./);
});

test("a failed, 5xx, malformed or missing hub gives the empty states, never an error page", async () => {
  for (const reply of [err(404), err(500), err(429), { status: 200, body: "nope" }, { status: 200, body: [] }] as Reply[]) {
    const r = await partnershipPage(dashOf(withHub(reply)));
    assert.equal(r.status, 200);
    const h = await text(r);
    assert.match(h, /No prospects yet/);
    assert.match(h, /No team members yet/);
    assert.match(h, /Your referral link is coming soon\./);
  }
});

test("a 401 on the hub signs the member out like the other reads", async () => {
  const r = await partnershipPage(dashOf(withHub(err(401))));
  assert.notEqual(r.status, 200);
});

test("prospects: stages map to the five chips, an unknown stage is Landing Page, the full mobile is shown as stored, no email", async () => {
  const h = await text(await partnershipPage(dashOf(withHub(HUB_ANSWER()))));
  const prospects = h.slice(h.indexOf('data-phq-body="prospects"'), h.indexOf('id="phq-sec-team"'));
  assert.match(prospects, /data-stage="added_to_cart"[\s\S]*?>Add to Cart</);
  assert.match(prospects, /data-stage="landing_page"[\s\S]*?>Landing Page</);
  assert.match(prospects, /data-stage="checked_out"[\s\S]*?>Checked Out</);
  assert.equal((prospects.match(/data-stage="landing_page"/g) ?? []).length, 2); // Visitor, and the unknown stage
  assert.doesNotMatch(prospects, /something_new|New Lead|Account Setup|Activated/);
  assert.match(prospects, /<span class="jr-pr-ct-t tnum">09171234321<\/span>/);
  assert.equal((prospects.match(/<div class="jr-pr-contact"><span class="jr-pr-none">–<\/span>/g) ?? []).length, 2); // empty mobile: Visitor and the unknown stage
  assert.match(prospects, /<span class="jr-pr-ct-t tnum">09179879876<\/span>/);
  assert.doesNotMatch(prospects, /••••/);
  assert.match(h, /<th scope="col">Contact<\/th>/); // the Store Prospect List table (jr-pr-table), the funnel line under each name
  assert.equal((prospects.match(/<span class="jr-pr-sub">Membership Pack page<\/span>/g) ?? []).length, (prospects.match(/data-phq-row/g) ?? []).length); // every row has the funnel line; an unknown source is the Membership Pack page
  assert.match(prospects, /Visitor/);
  assert.match(prospects, /style="width:75%"/);
  assert.doesNotMatch(prospects, /@|SP-|SMP\d|₱|PHP/); // no email, order number or amount
  const chips = h.slice(h.indexOf('data-phq-chips="prospects"'), h.indexOf('data-phq-chips="team"'));
  assert.deepEqual([...chips.matchAll(/data-stage="([a-z_]*)">([^<]+)</g)].map((m) => m[2]), ["All", "Landing Page", "Start Watching", "Done Watching", "Add to Cart", "Checked Out"]);
  assert.equal(stageOf("done_watching"), "done_watching");
  for (const bad of ["", null, 3, "activated", "new_lead"]) assert.equal(stageOf(bad), "landing_page");
});

test("My Team shows name, Member or Distributor, and the joined date; escaped", async () => {
  const f = withHub(HUB_ANSWER({ team: [{ id: "t1", name: "<i>Dan</i>", type: "member", joined: "2026-11-21T00:00:00Z" }, { id: "t2", name: "Eve T.", type: "distributor", joined: "2026-11-22T00:00:00Z" }, { id: "", name: "no id", type: "member", joined: "" }] }));
  const h = await text(await partnershipPage(dashOf(f)));
  const team = h.slice(h.indexOf('data-phq-body="team"'), h.indexOf('id="phq-sec-academy"'));
  assert.match(team, /&lt;i&gt;Dan&lt;\/i&gt;/);
  assert.match(team, />Member</);
  assert.match(team, />Distributor</);
  assert.match(team, /Nov 2[12], 2026|2[12] Nov/);
  assert.doesNotMatch(team, /no id/);
  assert.match(h, /Contacts<\/span> <span class="sec-count tnum">2<\/span>/);
});

test("the phone layout has no sideways scroll: the tables become stacked cards under 640px", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-partnership.css"), "utf8");
  const phone = css.slice(css.indexOf("@media (max-width: 640px)"));
  assert.match(phone, /table\.tbl \{ min-width: 0; \}/);
  assert.match(phone, /td\[data-label\]::before \{ content: attr\(data-label\)/);
});

test("the name cell does not use the member shell's .who class (its header rule hides every span inside it)", () => {
  const h = LABELLED(HUB);
  assert.match(h, /<div class="phq-who">/);
  assert.doesNotMatch(h, /<div class="who">/);
  const shell = readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", "member-base-css.ts"), "utf8");
  assert.match(shell, /\.who span\{display:none\}/); // the reason
});

test("the Prospects tab: the store owner (verified by the ping) gets the store-wide list and its scripts; a failed ping, a member or a distributor get their own referral prospects", async () => {
  const PING = ok({ ok: true });
  const ownerFake = (ping: Reply) => fake({ ...base({ capabilities: { store_owner: true } }), "member/partnership": [HUB_ANSWER()], "member/owner/ping": [ping] });
  const f = ownerFake(PING);
  const h = await text(await partnershipPage(dashOf(f)));
  assert.match(h, /id="phq-sec-prospects"[^]*?id="jr-root"/);
  assert.doesNotMatch(h, /data-phq-body="prospects"/);
  for (const js of ["owner-dash.js", "store-prospects.js", "store-prospects-boot.js"]) assert.match(h, new RegExp(`<script src="/assets/sante/js/${js}`));
  assert.match(h, /pack-store-prospects\.css/);
  // My Team is the store contacts screen for the owner (no Store Contacts item), with its sheets and scripts
  assert.match(h, /id="phq-sec-team"[^]*?id="ct-root"/);
  for (const js of ["store-contacts.js", "store-contacts-boot.js"]) assert.match(h, new RegExp(`<script src="/assets/sante/js/${js}`));
  assert.doesNotMatch(h, /store-distributors\.js|pack-store-distributors\.css|data-phq-tab="legacy"|phq-sec-legacy/); // Legacy Distributor loads only for the allowed account
  assert.match(h, /pack-store-contacts\.css/);
  assert.equal((h.match(/js\/owner-dash\.js/g) ?? []).length, 1);
  assert.doesNotMatch(h, /Store Contacts/);
  // the ping is not ok: the owner sees the own-referral table, like a member, and no owner script is loaded
  for (const bad of [err(404), ok({ ok: false })]) {
    const g = await text(await partnershipPage(dashOf(ownerFake(bad))));
    assert.match(g, /data-phq-body="prospects"/);
    assert.doesNotMatch(g, /id="jr-root"|store-prospects\.js|id="ct-root"/);
  }
  // a member and a distributor: their own prospects, no owner call at all
  for (const extra of [{}, { membership_type: "distributor", capabilities: { sms_marketing: true } }]) {
    const g = await text(await partnershipPage(dashOf(fake({ ...base(extra), "member/partnership": [HUB_ANSWER()] }))));
    assert.match(g, /data-phq-body="prospects"/);
    assert.doesNotMatch(g, /id="jr-root"|store-prospects\.js/);
  }
});

test("the hero: a distributor with no rank is at Distributor (Member checked, Distributor current); a plain member is at Member (current, the other seven greyed)", async () => {
  const d = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor" })))));
  assert.match(d, /data-phq="settings-rank">Distributor</);
  assert.match(d, /class="rr-step done"[^>]*data-rank="member"/);
  assert.match(d, /class="rr-step current"[^>]*data-rank="distributor"/);
  assert.equal((d.match(/Your rank</g) ?? []).length, 1);
  const m = await text(await partnershipPage(dashOf(fake(base({ membership_type: "member" })))));
  assert.match(m, /data-phq="settings-rank">Member</);
  assert.match(m, /class="rr-step current"[^>]*data-rank="member"/);
  assert.equal((m.match(/class="rr-step future"/g) ?? []).length, 7);
});

/* Legacy Distributor menu item (ClickUp z8uq9mq99c; Coach Ed, 2026-12-06): after Media Library, only when /me says capabilities.legacy_distributor (the Santé Barley store's owner) */
const LEGACY_OWNER = (legacy: unknown) => ({ ...base({ capabilities: { store_owner: true, legacy_distributor: legacy } }), "member/partnership": [ok({ referral_username: "juan", prospects: [], team: [] })], "member/owner/ping": [ok({ ok: true })] });

test("Legacy Subscribers: the menu item sits right after Media Library, with its section, script and sheet, only when capabilities.legacy_distributor is true", async () => {
  const h = await text(await partnershipPage(dashOf(fake(LEGACY_OWNER(true)))));
  assert.match(h, /data-phq-tab="media"[^]*?Media Library[^]*?<\/button><button[^>]*data-phq-tab="legacy"[^>]*>[^]*?Legacy Subscribers<\/span><\/button><button[^>]*data-phq-tab="settings"/);
  assert.match(h, /id="phq-sec-legacy"[^]*?id="phq-legacy-panel"/);
  assert.match(h, /data-dist-sample="\/assets\/sante\/data\/distributors-sample\.csv\?v=[0-9a-f]{8}"/);
  assert.match(h, /<script src="\/assets\/sante\/js\/store-distributors\.js/);
  assert.match(h, /pack-store-distributors\.css/);
  assert.ok(h.indexOf("owner-dash.js") < h.indexOf("store-distributors.js") && h.indexOf("store-distributors.js") < h.indexOf("pack-partnership.js"));
  assert.doesNotMatch(h, /\?tab=legacy/);
});

test("Legacy Subscribers: a missing or false capability (and any non-owner) gets no item, no section, no script and no sheet", async () => {
  for (const cap of [false, undefined]) {
    const h = await text(await partnershipPage(dashOf(fake(LEGACY_OWNER(cap)))));
    assert.doesNotMatch(h, /Legacy Subscribers|Legacy Distributor|data-phq-tab="legacy"|phq-sec-legacy|store-distributors\.js|pack-store-distributors\.css|data-dist-sample/);
  }
  for (const extra of [{}, { capabilities: { legacy_distributor: true } }]) { // a plain member, and a (never real) legacy flag without the store owner link: no owner list, so no item
    const h = await text(await partnershipPage(dashOf(fake({ ...base(extra), "member/partnership": [ok({ referral_username: "juan", prospects: [], team: [] })] }))));
    assert.doesNotMatch(h, /Legacy Distributor|phq-sec-legacy|store-distributors\.js/);
  }
  assert.equal(canLegacyDistributor({ capabilities: { legacy_distributor: true } }), true);
  assert.equal(canLegacyDistributor({ capabilities: {} }), false);
  assert.equal(canLegacyDistributor({}), false);
  assert.equal(canLegacyDistributor(null), false);
});

test("Legacy Subscribers: the menu function adds the item only with frame.legacy, right after Media Library; the page frame for the store pages links to #legacy", () => {
  const frame = { ...EMPTY_FRAME, legacy: true };
  const on = partnershipMenu(frame, "prospects", false).value;
  assert.ok(on.indexOf("Media Library") < on.indexOf("Legacy Subscribers") && on.indexOf("Legacy Subscribers") < on.indexOf("Settings"));
  assert.match(partnershipMenu(frame, "sms", true).value, /<a class="sec-tab" href="\/dashboard\/partnership\/#legacy">/);
  assert.doesNotMatch(partnershipMenu(EMPTY_FRAME, "prospects", false).value, /Legacy Subscribers/);
});

test("Legacy Subscribers: the old My Team ?tab=legacy address goes to #legacy when allowed and to the plain page otherwise", async () => {
  const at = (f: ReturnType<typeof fake>): Dash => ({ ...dashOf(f), call: { ...dashOf(f).call, request: new Request("http://www.santetest.com/dashboard/partnership/?tab=legacy") } });
  const allowed = await partnershipPage(at(fake(base({ capabilities: { store_owner: true, legacy_distributor: true } }))));
  assert.equal(allowed.status, 308);
  assert.equal(allowed.headers.get("location"), "/dashboard/partnership/#legacy");
  const other = await partnershipPage(at(fake(base({ capabilities: { store_owner: true } }))));
  assert.equal(other.status, 308);
  assert.equal(other.headers.get("location"), "/dashboard/partnership/");
});

test("Legacy Subscribers: pack-partnership.js ignores #legacy without the section, and mounts store-distributors.js only when the item opens", () => {
  const src = readFileSync(path.join(process.cwd(), "public", "assets", "sante", "js", "pack-partnership.js"), "utf8");
  assert.match(src, /"media", "legacy", "settings"/);
  assert.match(src, /!root\.querySelector\('\[data-phq-sec="' \+ name \+ '"\]'\)\) name = "prospects"/);
  assert.match(src, /m\.mount\(panel, \{ D: window\.NOOwner \}\)/);
  assert.match(src, /legacy\(name === "legacy"\)/);
});

test("LEGACY-TABLE-COLOR: the Legacy table head is the neutral grey of My Team, the Member chip is not green, and Change is not the bright link green", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-store-distributors.css"), "utf8");
  const js = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "store-distributors.js"), "utf8");
  const head = css.split("\n").find((l) => l.startsWith(".ds-root .ds-table thead th")) ?? "";
  assert.match(head, /background: #F4F8F5; color: #5B6B63;/); // pinned literals, the same as My Team's head
  assert.match(css, /html\[data-theme="dark"\] \.ds-root \.ds-table thead th \{ background: #121B17; color: #A9B8B0; \}/);
  const pros = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-store-prospects.css"), "utf8"); // Prospects and My Team (jr-pr-table) share this head
  assert.match(pros, /\.jr-pr-table thead th \{[^}]*background: var\(--tbl-head-bg, #F4F8F5\); color: var\(--tbl-head-ink, #5B6B63\);/);
  for (const f of ["pack-sms-base.css", "pack-partnership.css"]) assert.match(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", f), "utf8"), /--tbl-head-bg: #121B17; --tbl-head-ink: #A9B8B0;/);
  const part = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-partnership.css"), "utf8");
  assert.match(part, /\.phq \.tbl th \{[^}]*background: #F4F8F5; color: #5B6B63;/);
  assert.doesNotMatch(part.match(/\.phq \.tbl th \{[^}]*\}/)![0], /--tile|--sante-highlight/);
  assert.match(head, /font-size: 12px; font-weight: 700; letter-spacing: \.08em; text-transform: uppercase/); // the same label type as .jr-pr-table thead th
  assert.doesNotMatch(head.replace(/\/\*.*?\*\//, ""), /var\(|--tile|--link|--sante-highlight/);
  assert.doesNotMatch(js, /chip chip-info/); // the Member type chip is the neutral chip, as in My Team
  assert.doesNotMatch(js, /ds-c-type|membership_type === "member"/); // LEGACY-DIST-TABLE-REWORK: no Type column
  const edit = css.split("\n").find((l) => l.startsWith(".ds-root .ds-rank-edit")) ?? "";
  assert.match(edit, /color: var\(--text-2\)/);
  assert.doesNotMatch(edit, /--link/);
});

test("My Team for a Distributor: their own contacts screen and its scripts as the one My Team card; a Member sees the referral table only (DIST-CONTACTS-IN-MY-TEAM)", async () => {
  const dist = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor", capabilities: { sms_marketing: true } })))));
  const team = dist.slice(dist.indexOf('id="phq-sec-team"'), dist.indexOf('id="phq-sec-academy"'));
  assert.match(team, /id="ct-root"/);
  assert.doesNotMatch(team, /data-phq-chips="team"|Your referrals/); // one card: the referrals are rows of the contacts table
  assert.match(dist, /data-owner-api="\/dashboard\/sms\/api"/);
  assert.ok(dist.indexOf("owner-dash.js") < dist.indexOf("store-contacts.js") && dist.indexOf("store-contacts.js") < dist.indexOf("store-contacts-boot.js") && dist.indexOf("store-contacts-boot.js") < dist.indexOf("pack-partnership.js"));
  assert.match(dist, /pack-store-contacts\.css/);
  const member = await text(await partnershipPage(dashOf(fake(base()))));
  assert.doesNotMatch(member, /ct-root|owner-dash\.js|store-contacts/);
  assert.match(member, /data-phq-chips="team"/);
});

/* PACK-LINK-WWW (ClickUp z8uq9mtv8m): on the member host the referral link carries the public site host. */
const MEMBER_ENV = { STOREFRONT_MEMBER_HOST: "dash.twcako.com", STOREFRONT_MEMBER_SITE_HOST: "twcako.com" };
const hostReq = (h: string) => new Request("http://localhost/dashboard/partnership/", { headers: { host: h } });
test("linkHost: the member host with the site host set gives the site host, port dropped from the match", () => {
  assert.equal(linkHost(hostReq("dash.twcako.com"), MEMBER_ENV), "twcako.com");
  assert.equal(linkHost(hostReq("dash.twcako.com:3466"), MEMBER_ENV), "twcako.com");
});
test("linkHost: the member host with the site host unset keeps the served host", () => {
  assert.equal(linkHost(hostReq("dash.twcako.com"), { STOREFRONT_MEMBER_HOST: "dash.twcako.com" }), "dash.twcako.com");
  assert.equal(linkHost(hostReq("dash.twcako.com"), {}), "dash.twcako.com");
});
test("linkHost: a Santé store host keeps its own host", () => {
  assert.equal(linkHost(hostReq("billing-test-a.storefronts-staging.negosyonline.com"), MEMBER_ENV), "billing-test-a.storefronts-staging.negosyonline.com");
});
test("Referral Links rows carry the site host and ?ref on the member host", () => {
  const link = referralLink(linkHost(hostReq("dash.twcako.com"), MEMBER_ENV), "juan");
  const h = String(referralLinksContent({ ...HUB, referral_link: link }).value);
  assert.match(h, /data-phq-copy="https:\/\/twcako\.com\/funnel\/membership-pack\/\?ref=juan"/);
  assert.match(h, /data-phq-copy="https:\/\/twcako\.com\/funnel\/upgrade-sale\/\?ref=juan"/);
  assert.doesNotMatch(h, /dash\.twcako\.com/);
});
