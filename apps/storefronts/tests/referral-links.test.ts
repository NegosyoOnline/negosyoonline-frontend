/* The Referral Links page, /dashboard/partnership/referral-links/ (ClickUp z8uq9mq94d): the menu entry and its active state, one row per shareable page with the member's own
   username link, Copy, Share and Open, no link without a username, the compact hero, and the page's gate. The Django answers are faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { referralLinksPage } from "../src/lib/referral-links-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { REFERRAL_PAGES, referralLinkFor } from "../src/views/sante/partnership-config.ts";
import { SITE } from "./site.ts";
import vm from "node:vm";
import { PARTNERSHIP_HOME, bottomItems, menuSections } from "../src/views/sante/member.ts";
import { REFERRAL_LINKS_PATH } from "../src/views/sante/partnership.ts";
import { storeContactsPage, storeProspectsPage } from "../src/lib/owner-flow.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
function fake(replies: Record<string, Reply[]>) {
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    const next = (replies[route] ?? []).shift();
    if (!next) return Promise.resolve(Response.json({ error: { code: "x", message: "x" } }, { status: 404 }));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>): Dash {
  return {
    site: SITE, now: new Date("2026-12-01T00:00:00Z"), appUrl: "",
    call: { request: new Request("http://www.santetest.com/dashboard/partnership/referral-links/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const MEMBER = { id: "m1", full_name: "Ana Reyes", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true };
const answers = (type: string, username = "ana.reyes") => fake({
  "member/me": [ok({ member: { ...MEMBER, membership_type: type } })], "member/pack": [ok({ pack: null, registration: null })],
  "member/partnership": [ok({ referral_link: username ? `https://www.santetest.com/funnel/upgrade-sale/?ref=${username}` : "", referral_username: username, prospects: [], team: [] })],
});

test("referralLinkFor keeps the member's host and ref and swaps the path; no link gives none", () => {
  assert.equal(referralLinkFor("https://www.santetest.com/funnel/upgrade-sale/?ref=ana.reyes", "/funnel/membership-pack/"), "https://www.santetest.com/funnel/membership-pack/?ref=ana.reyes");
  assert.equal(referralLinkFor("", "/funnel/x/"), "");
  assert.equal(referralLinkFor("not a url", "/funnel/x/"), "");
});

test("a Member and a Distributor each see both pages with their own username link, icon-only Copy and Open, one-line descriptions, no Share, and no 'funnel' wording", async () => {
  for (const type of ["member", "distributor"]) {
    const res = await referralLinksPage(dashOf(answers(type)));
    assert.equal(res.status, 200);
    const h = await res.text();
    assert.match(h, /<title>Referral Links \|/);
    assert.match(h, /data-md-page="partnership-referral-links"/);
    assert.match(h, /<a class="sec-tab active" href="\/dashboard\/partnership\/referral-links\/" aria-current="page" data-phq="referral-links-tab">[\s\S]*?Referral Links/);
    for (const p of REFERRAL_PAGES) {
      const link = `https://www.santetest.com${p.path}?ref=ana.reyes`;
      const row = h.slice(h.indexOf(`data-referral="${p.key}"`));
      const end = row.indexOf("</li>");
      const r = row.slice(0, end);
      assert.ok(r.includes(`data-phq-copy="${link}"`) && r.includes(`href="${link}" target="_blank"`), p.key);
      assert.ok(r.includes(`class="rl-link tnum" title="${link}">${link}</div>`), p.key); // the full URL with https://, one line by CSS
      assert.match(r, /class="rl-group"><div class="rl-link[\s\S]*rl-icon[\s\S]*rl-icon[\s\S]*<\/div>\s*$/); // box, Copy and Open are one input group
      assert.match(r, /aria-label="Copy link" title="Copy link"[\s\S]*aria-label="Open page" title="Open page"/);
      assert.doesNotMatch(r, />Copy<|>Share<|>Open<|data-phq-share|rl-hint|rl-purpose/); // icon-only buttons, no Share
      assert.ok(r.includes(`<p class="rl-desc" title="${p.description}">${p.description}</p>`), p.key);
    }
    assert.doesNotMatch(h.slice(h.indexOf("phq-cols")), /funnel(?!\/)/i); // path segments only, never shown wording
    assert.doesNotMatch(h, /Your referral link<|rank-eyebrow|ref-bar/);
    assert.match(h, /For anyone new to Santé\. They get 2 boxes of Santé Barley and unlock a lifetime membership, and they join your team\./);
    assert.match(h, /For TWC affiliates who are not yet Santé Members\. They can upgrade to a Santé membership during the limited-time Upgrade Sale\./);
    assert.ok(h.includes('href="https://www.santetest.com/funnel/membership-pack/?ref=ana.reyes"') && !h.includes("landing-page"));
  }
});

test("no username: the card says the link is coming soon and no row has Copy or Open", async () => {
  const h = await (await referralLinksPage(dashOf(answers("member", "")))).text();
  assert.match(h, /Your referral link is coming soon\./);
  assert.doesNotMatch(h, /data-phq-copy|data-phq-share|aria-label="Open page"/);
});

test("the Partnership page: the menu lists Referral Links (not active), the hero is only the rail", async () => {
  const h = await (await partnershipPage(dashOf(answers("member")))).text();
  assert.match(h, /<a class="sec-tab" href="\/dashboard\/partnership\/referral-links\/" data-phq="referral-links-tab">[\s\S]*?Referral Links/);
  assert.doesNotMatch(h, /rank-eyebrow|rank-badge|ref-bar|Your referral link</);
  assert.match(h, /class="rank-rail"/);
});

test("the script has no Share wiring; the sheet keeps the link and the description to one line each", () => {
  const root = path.join(import.meta.dirname, "../public/assets/sante");
  const js = readFileSync(path.join(root, "js/pack-partnership.js"), "utf8");
  assert.doesNotMatch(js, /navigator\.share|data-phq-share/);
  assert.match(js, /data-phq-copy/);
  const css = readFileSync(path.join(root, "css/pack-partnership.css"), "utf8");
  assert.match(css, /\.phq \.rl-row/);
  assert.match(css, /\.phq \.rl-link \{[^}]*white-space: nowrap; overflow: hidden; text-overflow: ellipsis;/);
  assert.doesNotMatch(css, /\.phq \.rl-desc \{[^}]*(nowrap|ellipsis)/); // the description may wrap
  assert.match(css, /\.phq \.rl-group/);
  assert.match(css, /html\[data-theme="dark"\] \.phq \.rl-link/);
});

test("menu order: Referral Links first, then Prospects, My Team, SMS Marketing, Academy, Media Library, Settings; Prospects stays the default body", async () => {
  const f = fake({ "member/me": [ok({ member: { ...MEMBER, membership_type: "distributor", capabilities: { sms_marketing: true } } })], "member/pack": [ok({ pack: null, registration: null })], "member/partnership": [ok({ referral_link: "https://www.santetest.com/funnel/upgrade-sale/?ref=ana", referral_username: "ana", prospects: [], team: [] })] });
  const h = await (await partnershipPage(dashOf(f))).text();
  const tabs = h.slice(h.indexOf('class="sec-tabs"'), h.indexOf("phq-body"));
  const at = ["Referral Links", "Prospects", "Contacts", "SMS Marketing", "Academy", "Media Library", "Settings"].map((l) => tabs.indexOf(`<span class="sec-lbl">${l}</span>`));
  assert.ok(at.every((n, i) => n > -1 && (i === 0 || n > at[i - 1])), at.join());
  assert.match(tabs, /aria-selected="true" data-phq-tab="prospects"/);
});


/* ---- REFLINKS-DEFAULT-LANDING (Coach Ed, 2026-12-06): Partnership opens Referral Links, not Prospects ------------------ */
test("Partnership in the top bar and the phone bar leads to Referral Links, for every member type", async () => {
  assert.equal(PARTNERSHIP_HOME, REFERRAL_LINKS_PATH);
  for (const owner of [false, true]) {
    assert.equal(menuSections(owner).find((s) => s.key === "partnership")?.path, REFERRAL_LINKS_PATH);
    assert.equal(bottomItems(owner).find((n) => n.key === "partnership")?.path, REFERRAL_LINKS_PATH);
  }
  for (const type of ["member", "distributor"]) {
    const h = await (await referralLinksPage(dashOf(answers(type)))).text();
    assert.match(h, /<a href="\/dashboard\/partnership\/referral-links\/" aria-current="page">Partnership<\/a>/); // still highlighted in the bar
    assert.match(h, /<a class="mbn-item is-active" href="\/dashboard\/partnership\/referral-links\/" aria-current="page">/);
    assert.match(h, /<a class="sec-tab active" href="\/dashboard\/partnership\/referral-links\/" aria-current="page"/); // Referral Links is the active menu item
  }
});

function runPartnershipScript(url: { hash: string; search: string }) {
  const js = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/pack-partnership.js"), "utf8");
  const replaced: string[] = [];
  const el = { querySelector: (q: string) => (q === "[data-phq-sec]" ? {} : null), querySelectorAll: () => [], addEventListener() {} };
  const ctx = { document: { querySelector: () => el, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} }, window: { addEventListener() {} }, location: { ...url, replace: (u: string) => replaced.push(u) }, history: { replaceState() {} } };
  vm.runInNewContext(js, ctx);
  return replaced;
}
test("the bare Partnership page goes to Referral Links on the client; #sections and queries are left alone", () => {
  assert.deepEqual(runPartnershipScript({ hash: "", search: "" }), [REFERRAL_LINKS_PATH]);
  for (const hash of ["#prospects", "#team", "#legacy", "#academy", "#media", "#settings"]) assert.deepEqual(runPartnershipScript({ hash, search: "" }), [], hash);
  assert.deepEqual(runPartnershipScript({ hash: "#media", search: "?q=a" }), []);
  assert.deepEqual(runPartnershipScript({ hash: "", search: "?q=a" }), []);
});

test("the server page still draws Prospects, the in-page menu and the hash links; the old store addresses keep their hash redirects", async () => {
  const h = await (await partnershipPage(dashOf(answers("member")))).text();
  assert.match(h, /data-phq-tab="prospects"/);
  assert.match(h, /data-phq-sec="prospects"/);
  const prospects = await storeProspectsPage(dashOf(answers("member")));
  assert.equal(prospects.headers.get("location"), "/dashboard/partnership/#prospects");
  const team = await storeContactsPage(dashOf(answers("member")));
  assert.equal(team.headers.get("location"), "/dashboard/partnership/#team");
});
