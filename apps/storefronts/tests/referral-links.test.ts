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
import { PARTNERSHIP_PATH } from "../src/views/sante/partnership.ts";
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

test("menu order: Academy first, then Referral Links, Prospects, My Team, SMS Marketing, Media Library; no Settings and no Legacy; Academy is the default body (PARTNERSHIP-MENU, Coach Ed 2026-12-15)", async () => {
  const f = fake({ "member/me": [ok({ member: { ...MEMBER, membership_type: "distributor", capabilities: { sms_marketing: true } } })], "member/pack": [ok({ pack: null, registration: null })], "member/partnership": [ok({ referral_link: "https://www.santetest.com/funnel/upgrade-sale/?ref=ana", referral_username: "ana", prospects: [], team: [] })], "member/training/courses": [ok({ courses: [], resume: null })], "member/media": [ok({ items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } })] });
  const h = await (await partnershipPage(dashOf(f))).text();
  const tabs = h.slice(h.indexOf('class="sec-tabs"'), h.indexOf("phq-body"));
  const at = ["Academy", "Referral Links", "Prospects", "Contacts", "SMS Marketing", "Media Library"].map((l) => tabs.indexOf(`<span class="sec-lbl">${l}</span>`));
  assert.ok(at.every((n, i) => n > -1 && (i === 0 || n > at[i - 1])), at.join());
  assert.doesNotMatch(tabs, /Settings|Legacy/);
  assert.match(tabs, /aria-selected="true" data-phq-tab="academy"/);
  assert.match(tabs, /class="sec-tab active" type="button" role="tab" aria-selected="true" data-phq-tab="academy"/);
  assert.match(h, /data-phq-default="academy"/);
  assert.match(h, /<div id="phq-sec-academy" class="phq-sec" data-phq-sec="academy">/); // shown without a script
  assert.match(h, /<div id="phq-sec-prospects" class="phq-sec" data-phq-sec="prospects" hidden>/);
});


/* ---- PARTNERSHIP-MENU (Coach Ed, 2026-12-15): Partnership opens Academy (this replaces REFLINKS-DEFAULT-LANDING of 2026-12-06) ------------------ */
test("Partnership in the top bar and the phone bar leads to the Partnership page (it opens on Academy), for every member type", async () => {
  assert.equal(PARTNERSHIP_HOME, PARTNERSHIP_PATH);
  for (const owner of [false, true]) {
    assert.equal(menuSections(owner).find((s) => s.key === "partnership")?.path, PARTNERSHIP_PATH);
    assert.equal(bottomItems(owner).find((n) => n.key === "partnership")?.path, PARTNERSHIP_PATH);
  }
  for (const type of ["member", "distributor"]) {
    const h = await (await referralLinksPage(dashOf(answers(type)))).text();
    assert.match(h, /<a href="\/dashboard\/partnership\/" aria-current="page">Partnership<\/a>/); // still highlighted in the bar
    assert.match(h, /<a class="mbn-item is-active" href="\/dashboard\/partnership\/" aria-current="page">/);
    assert.match(h, /<a class="sec-tab active" href="\/dashboard\/partnership\/referral-links\/" aria-current="page"/); // Referral Links is the active menu item
  }
});

function runPartnershipScript(url: { hash: string; search: string }, attrs: Record<string, string> = { "data-phq-default": "academy" }, sections = ["academy", "prospects", "team", "media"]) {
  const js = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/pack-partnership.js"), "utf8");
  const replaced: string[] = [];
  const shown: string[] = [];
  const secs = sections.map((n) => ({ getAttribute: () => n, set hidden(v: boolean) { if (!v) shown.push(n); } }));
  const el = {
    getAttribute: (k: string) => attrs[k] ?? null,
    querySelector: (q: string) => { if (q === "[data-phq-sec]") return secs[0] ?? null; const m = /^\[data-phq-sec="([\w-]+)"\]$/.exec(q); return m && sections.includes(m[1]) ? {} : null; },
    querySelectorAll: (q: string) => (q === "[data-phq-sec]" ? secs : []), addEventListener() {},
  };
  const ctx = { document: { querySelector: () => el, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} }, window: { addEventListener() {} }, location: { ...url, replace: (u: string) => replaced.push(u) }, history: { replaceState() {} } };
  vm.runInNewContext(js, ctx);
  return { replaced, shown };
}
test("the bare Partnership page opens Academy on the client (no redirect any more); an unknown or removed #hash (#settings, #legacy) also opens Academy; #sections open themselves", () => {
  assert.deepEqual(runPartnershipScript({ hash: "", search: "" }), { replaced: [], shown: ["academy"] });
  for (const hash of ["#settings", "#legacy", "#nonsense"]) assert.deepEqual(runPartnershipScript({ hash, search: "" }), { replaced: [], shown: ["academy"] }, hash);
  for (const name of ["prospects", "team", "academy", "media"]) assert.deepEqual(runPartnershipScript({ hash: `#${name}`, search: "" }), { replaced: [], shown: [name] }, name);
  assert.deepEqual(runPartnershipScript({ hash: "#media", search: "?q=a" }), { replaced: [], shown: ["media"] });
  assert.deepEqual(runPartnershipScript({ hash: "", search: "?q=a" }), { replaced: [], shown: ["academy"] });
});

test("an old Partnership #legacy address goes to the Command Center for the owner only (data-phq-cc); the Command Center keeps its own #legacy", () => {
  const owner = { "data-phq-default": "academy", "data-phq-cc": "1" };
  assert.deepEqual(runPartnershipScript({ hash: "#legacy", search: "" }, owner).replaced, ["/dashboard/command-center/#legacy"]);
  assert.deepEqual(runPartnershipScript({ hash: "#legacy", search: "" }).replaced, []); // not the owner: falls to Academy
  assert.deepEqual(runPartnershipScript({ hash: "#legacy", search: "" }, { "data-phq-default": "legacy", "data-phq-cc": "1" }, ["legacy", "overview"]), { replaced: [], shown: ["legacy"] }); // the Command Center itself has the section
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
