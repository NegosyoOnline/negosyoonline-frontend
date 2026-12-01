/* The member Partnership page, Partner HQ (ClickUp z8uq9mn1wm): the rank ladder, the zero and empty states while the hub route is
   not built (404), the data states, the SMS Marketing tab (Distributor only), the Settings shell (no token fields), the Training
   and Media tabs, site isolation, and the sign-out and rejected-order paths. The Django answers are faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { partnershipPage, canSmsMarketing, membershipLabel } from "../src/lib/partnership-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { academyCount, partnershipContent } from "../src/views/sante/partnership.ts";
import { EMPTY_HUB, rankState, type Hub } from "../src/views/sante/partnership-config.ts";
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
  referral_link: "https://www.santebarleyph.com/?ref=juan", referral_username: "juan", partner_count: 3,
  prospects: [{ id: "p1", name: "Ana <b>Reyes</b>", source: "Messenger", video_percent: 80, stage: "done_watching", last_activity: "2026-11-30T05:00:00Z" }, { id: "p2", name: "Ben Cruz", source: "", video_percent: 0, stage: "new_lead", last_activity: "" }],
  team: [{ id: "t1", name: "Cara Lim", type: "distributor", joined: "2026-11-20T00:00:00Z" }, { id: "t2", name: "Dan Ong", type: "member", joined: "2026-11-21T00:00:00Z" }],
};
const LABELLED = (hub: Hub) => partnershipContent({ hub, academy: { state: "ok", courses: [] }, media: { state: "ok", count: 0, items: [] }, sms: false, label: "Member" }).value;
const base = (extra: Record<string, unknown> = {}, courses: Reply = COURSES, media: Reply = MEDIA) =>
  ({ "member/me": [ME(extra)], "member/pack": [FREE], "member/training/courses": [courses], "member/media": [media] });
const text = (r: Response) => r.text();

test("the rank ladder is TWCinc's: Warrior 0, Elite 2, Master 10, Grandmaster 25, Epic 50, Legend 100", () => {
  const r0 = rankState(0);
  assert.equal(r0.current.name, "Warrior");
  assert.equal(r0.next?.name, "Elite");
  assert.equal(r0.remaining, 2);
  assert.equal(r0.ring_percent, 0);
  assert.deepEqual(r0.rail.map((t) => `${t.name} ${t.threshold}`), ["Warrior 0", "Elite 2", "Master 10", "Grandmaster 25", "Epic 50", "Legend 100"]);
  const r3 = rankState(3);
  assert.equal(r3.current.name, "Elite");
  assert.equal(r3.remaining, 7);
  assert.equal(r3.ring_percent, 13); // (3-2)/(10-2) = 12.5, half up as ranks.py
  assert.deepEqual(r3.rail.map((t) => t.state), ["done", "current", "future", "future", "future", "future"]);
  const top = rankState(150);
  assert.equal(top.current.name, "Legend");
  assert.equal(top.next, null);
  assert.equal(top.ring_percent, 100);
});

test("no hub route is called: the page renders the zero and empty states on its own: Warrior, no link, Copy disabled, no prospects, no team", async () => {
  const f = fake(base());
  const r = await partnershipPage(dashOf(f));
  assert.equal(r.status, 200);
  assert.ok(!f.calls.some((c) => c.path.includes("partnership")), "no storefront/v1/member/partnership/ call");
  const h = await text(r);
  assert.match(h, /Partnership Program/);
  assert.match(h, /Partner HQ/);
  assert.match(h, /Warrior/);
  assert.match(h, /0 Partners/);
  assert.match(h, /<b>2<\/b> to Elite/);
  assert.match(h, /Your referral link is coming soon\./);
  assert.match(h, /<button class="ref-copy" type="button" disabled>/);
  assert.match(h, /No prospects yet/);
  assert.match(h, /No team members yet/);
  assert.doesNotMatch(h, /TWC/);
  assert.match(h, /data-md-page="partnership"/);
  assert.match(h, /css\/pack-partnership\.css/);
  assert.match(h, /js\/pack-partnership\.js/);
});

test("the empty states render from EMPTY_HUB: Prospects and My Team with count 0, stage chips and search kept", () => {
  const h = LABELLED(EMPTY_HUB);
  assert.match(h, /Prospects <span class="sec-count tnum">0<\/span>/);
  assert.match(h, /My Team <span class="sec-count tnum">0<\/span>/);
  assert.match(h, /No prospects yet/);
  assert.match(h, /No team members yet/);
  assert.match(h, /data-phq-search="prospects"/);
  assert.match(h, /data-phq-search="team"/);
  assert.equal((h.match(/data-phq-chips="prospects"[\s\S]*?<\/div>/)?.[0].match(/<button/g) ?? []).length, 9); // All + the eight stages
  assert.equal(rankState(EMPTY_HUB.partner_count).current.name, "Warrior");
});

test("the five tabs show their counts, and Media Library the count from the member's own media", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  for (const label of ["Prospects", "My Team", "Partner Academy", "Media Library", "Settings"]) assert.match(h, new RegExp(`data-phq-tab="[a-z]+"[^>]*>[\\s\\S]*?${label}`));
  assert.match(h, /Partner Academy <span class="sec-count tnum">1\/3<\/span>/);
  assert.match(h, /Media Library <span class="sec-count tnum">7<\/span>/);
});

test("populated hub (what a later backend feeds): link with Copy, partner count and rank, prospects and team rows, every value escaped, every stage chip", async () => {
  const h = LABELLED(HUB);
  assert.match(h, /data-phq-copy="https:\/\/www\.santebarleyph\.com\/\?ref=juan"/);
  assert.match(h, /santebarleyph\.com\/\?ref=juan<\/span>/);
  assert.match(h, /Elite/);
  assert.match(h, /3 Partners/);
  assert.match(h, /Ana &lt;b&gt;Reyes&lt;\/b&gt;/);
  assert.doesNotMatch(h, /<b>Reyes/);
  assert.match(h, /Done Watching/);
  assert.match(h, /data-stage="new_lead"[^>]*data-text="ben cruz /);
  assert.match(h, /Cara Lim/);
  assert.match(h, /Distributor/);
  assert.doesNotMatch(h, /No prospects yet/);
  assert.doesNotMatch(h, /No team members yet/);
  for (const s of ["New Lead", "Landing Page", "Start Watching", "Done Watching", "Add to Cart", "Checked Out", "Account Setup", "Activated"]) assert.match(h, new RegExp(`data-stage="[a-z_]+">${s}<`));
});

test("SMS Marketing: hidden for a Member, shown (linking /dashboard/sms/) for a Distributor", async () => {
  const member = await text(await partnershipPage(dashOf(fake(base()))));
  assert.doesNotMatch(member, /SMS Marketing/);
  assert.doesNotMatch(member, /\/dashboard\/sms\//);
  const off = await text(await partnershipPage(dashOf(fake(base({ capabilities: { sms_marketing: false } })))));
  assert.doesNotMatch(off, /SMS Marketing/);
  const dist = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor", capabilities: { sms_marketing: true } })))));
  assert.match(dist, /<a class="sec-tab sec-tab-link" href="\/dashboard\/sms\/" data-phq="sms-tab">[\s\S]*?SMS Marketing/);
});

test("canSmsMarketing reads only capabilities.sms_marketing === true", () => {
  assert.equal(canSmsMarketing({ capabilities: { sms_marketing: true } }), true);
  for (const v of [null, undefined, {}, { capabilities: null }, { capabilities: {} }, { capabilities: { sms_marketing: "true" } }, { capabilities: { sms_marketing: 1 } }, { membership_type: "distributor" }, "x"]) assert.equal(canSmsMarketing(v), false);
});

test("Settings is a shell with the referral username and link, and no token, password or chatbot fields", async () => {
  const h = LABELLED(HUB);
  const settings = h.slice(h.indexOf('id="phq-sec-settings"'), h.indexOf('<div class="phq-toast"'));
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

test("Partner Academy lists the member's Training courses with progress and links to /dashboard/training/<id>/", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(h, /href="\/dashboard\/training\/crs_1\/"/);
  assert.match(h, /How to use the &lt;App&gt;/);
  assert.match(h, /1 of 3 Courses Complete/);
  assert.match(h, /Coming Soon/);
  assert.match(h, /href="\/dashboard\/training\/"/);
  assert.deepEqual(academyCount([{ coming_soon: false, total_lessons: 2, percent: 100 }, { coming_soon: true, total_lessons: 0, percent: 0 }] as never), { done: 1, total: 2 });
  const none = await text(await partnershipPage(dashOf(fake(base({}, NO_COURSES)))));
  assert.match(none, /No courses yet/);
});

test("Media Library tab shows the member's media (escaped, public store only) and links to /dashboard/media/", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(h, /data-phq="media-strip"/);
  assert.match(h, /aria-label="Promo &lt;one&gt;"/);
  assert.match(h, /Open the Media Library \(7\)/);
  assert.match(h, /href="\/dashboard\/media\/"/);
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
  assert.match(h, /Partner HQ/);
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
  assert.match(css, /outline: 2px solid #6C8CFF/);
  assert.doesNotMatch(css, /#(?:C9A227|E1C341|E4C96A|FFD700|D4AF37)/i);
  assert.match(css, /html\[data-theme="dark"\]/);
});

test("the header chip says Member, or Distributor only when membership_type is \"distributor\"; the rest of the page is the same", async () => {
  const strip = (h: string) => h.replace(/<span class="ph-label[^>]*>[^<]*<\/span>/, "").replace(/<a class="sec-tab sec-tab-link"[\s\S]*?<\/a>/, "");
  const m = await text(await partnershipPage(dashOf(fake(base({ membership_type: "member" })))));
  const d = await text(await partnershipPage(dashOf(fake(base({ membership_type: "distributor", capabilities: { sms_marketing: true } })))));
  assert.match(m, /data-phq="label">Member</);
  assert.match(d, /data-phq="label">Distributor</);
  assert.equal(strip(m).replace(/\s+/g, " "), strip(d).replace(/\s+/g, " ")); // same page, same ranks, link, prospects and team
  const none = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(none, /data-phq="label">Member</);
  for (const v of [null, {}, { membership_type: "Distributor" }, { membership_type: 1 }, "x"]) assert.equal(membershipLabel(v), "Member");
  assert.equal(membershipLabel({ membership_type: "distributor" }), "Distributor");
});

test("Partnership is in the top bar and the phone bar, and highlighted on its own page", async () => {
  const h = await text(await partnershipPage(dashOf(fake(base()))));
  assert.match(h, /<a href="\/dashboard\/partnership\/" aria-current="page">Partnership<\/a>/);
  assert.match(h, /<a class="mbn-item is-active" href="\/dashboard\/partnership\/" aria-current="page">/);
});
