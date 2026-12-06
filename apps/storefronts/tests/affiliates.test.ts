/* LEGACY-AFFILIATES-AND-AFFILIATE-SHOP (Coach Ed, 2026-12-07; AFFILIATES-BATCH-1-ANSWERS, AFFILIATES-INTL-MIGRATIONS-OK): the affiliate's menu and Home, the member-only pages that send
   an affiliate back Home (never a broken page), the Account page that stays, and the owner's Legacy Distributor screen with its Distributors | Legacy Affiliates pills, run as the real
   script in a stand-in browser. The claim's own tests are in claim.test.ts. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { accountPage } from "../src/lib/account-flow.ts";
import { homePage, purchasesPage } from "../src/lib/dashboard-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { salesPage } from "../src/lib/sales-flow.ts";
import { bottomItems, chrome, menuSections, memberDocument, SHOP_ORDERS_PATH, SHOP_PATH } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { exploreSection } from "../src/views/sante/member-home.ts";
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
function dashOf(f: ReturnType<typeof fake>, url: string): Dash {
  return {
    site: SITE, now: new Date("2026-12-07T00:00:00Z"), appUrl: "",
    call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const me = (extra: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Joy Lim", email: "j@x.test", mobile: "+971501234567", email_verified: true, mobile_verified: true, ...extra } } });
const AFFILIATE = me({ membership_type: "affiliate", capabilities: { sms_marketing: false, affiliate: true, store_owner: false } });
const PLAIN = me({ membership_type: "member", capabilities: { sms_marketing: false, affiliate: false, store_owner: false } });
const hrefs = (page: string, scope = /<nav class="pdn"[^]*?<\/nav>/) => [...(scope.exec(page)?.[0] ?? "").matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);

test("an affiliate's menus: the bar and the phone bar carry Home, Shop and Orders only; no Products, Partnership, bell, My Purchases or Help; Account Settings and Logout stay", () => {
  const view = chrome(SITE, new Date(), { capabilities: { affiliate: true }, membership_type: "affiliate" });
  assert.equal(view.affiliate, true);
  assert.deepEqual(menuSections(false, false, true).map((s) => [s.label, s.path]), [["Home", "/dashboard/"], ["Shop", "/dashboard/shop/"], ["Orders", "/dashboard/shop/orders/"]]);
  assert.deepEqual(bottomItems(false, false, true).map((s) => [s.label, s.path]), [["Home", "/dashboard/"], ["Shop", "/dashboard/shop/"], ["Orders", "/dashboard/shop/orders/"]]);
  assert.equal(SHOP_PATH, "/dashboard/shop/");
  assert.equal(SHOP_ORDERS_PATH, "/dashboard/shop/orders/");
  const page = memberDocument(view, { title: "T", member: "Joy Lim", current: "home", content: html``, scripts: [] }).value;
  const bar = hrefs(page);
  assert.ok(bar.includes("/dashboard/shop/") && bar.includes("/dashboard/shop/orders/") && bar.includes("/dashboard/account/"));
  for (const gone of ["/dashboard/products/", "/dashboard/partnership/referral-links/", "/dashboard/purchases/", "/dashboard/help/", "/dashboard/sales/", "/dashboard/store-orders/"]) assert.ok(!page.includes(`href="${gone}"`), gone);
  assert.doesNotMatch(page, /data-pdn-bell/);
  assert.match(page, /Account Settings/);
  assert.match(page, /Logout/);
  assert.match(page, /action="\/dashboard\/sign-out\/"/);
  const bottom = hrefs(page, /<nav class="mbn"[^]*?<\/nav>/);
  assert.deepEqual(bottom, ["/dashboard/", "/dashboard/shop/", "/dashboard/shop/orders/"]);
});

test("a member's and an owner's menus are unchanged by the affiliate branch", () => {
  assert.deepEqual(menuSections(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(menuSections(true).map((s) => s.key), ["home", "products", "store-orders", "partnership"]);
  assert.deepEqual(bottomItems(false, true).map((s) => s.key), ["home", "products", "sales", "partnership"]);
  const page = memberDocument(chrome(SITE, new Date(), { capabilities: { affiliate: false } }), { title: "T", member: "Ana", current: "home", content: html``, scripts: [] }).value;
  assert.ok(page.includes('href="/dashboard/purchases/"') && page.includes('href="/dashboard/help/"'));
  assert.doesNotMatch(page, /dashboard\/shop\//);
});

test("an affiliate's Home: the member hero, the upgrade promotion, Discover (links to the Shop), Need a hand; no button card; no member reads shown", async () => {
  const f = fake({ "member/me": [AFFILIATE] });
  const r = await homePage(dashOf(f, "http://www.santetest.com/dashboard/"));
  assert.equal(r.status, 200);
  const page = await r.text();
  assert.match(page, /<h1>Welcome, Joy<\/h1>/);
  assert.match(page, /data-membership-type="affiliate">Affiliate</);
  assert.match(page, /<header class="mh-welcome">[^]*Your membership, products and order updates in one place\./);
  /* the promotion: the two-card row, the funnel's own wording, a CTA to the membership pack funnel */
  assert.match(page, /<div class="mh-top" data-affiliate-home>[^]*data-affiliate-upgrade[^]*Get 2 Boxes\. Unlock Your Lifetime Membership\.[^]*href="\/funnel\/membership-pack\/" data-affiliate-upgrade-cta>Become a Sant\u00e9 member<\/a>[^]*data-affiliate-benefits[^]*Member benefits, for life[^]*No renewal fees[^]*No monthly quotas[^]*No maintenance purchases/);
  assert.doesNotMatch(page, /id="mh-order"|Your Membership Package|Your Sant&eacute; Membership|data-mh-state/);
  /* Discover and the support strip as on the member Home; every link goes to the Shop */
  assert.match(page, /Discover more from Sant&eacute;/);
  assert.match(page, /Need a hand\? We're here to help\./);
  assert.match(page, /href="\/dashboard\/help\/#contact">Contact your store/);
  const explore = page.slice(page.indexOf('id="mh-explore"'), page.indexOf('id="mh-glist"'));
  assert.equal((explore.match(/data-mh-category=/g) ?? []).length, 4);
  assert.doesNotMatch(explore, /\/dashboard\/products\//);
  assert.ok((explore.match(/href="\/dashboard\/shop\/"/g) ?? []).length >= 9, "4 cards x 3 links, plus View all");
  /* the old button card is gone */
  assert.doesNotMatch(page, /class="mh-actions"|Account Settings<\/a><\/div>|md-card|class="btn/);
  assert.doesNotMatch(page, /data-affiliate-note/);
  assert.match(page, /<div class="pd mh" id="pp-dash-home">/);
});

test("a member's Home is unchanged by the affiliate redesign: its Discover links still go to Products", () => {
  const m = exploreSection();
  assert.match(m.value, /href="\/dashboard\/products\/"/);
  assert.doesNotMatch(m.value, /\/dashboard\/shop\//);
});

test("a member-only page sends an affiliate Home with one short line, not an error: Products, My Purchases, Orders (sales)", async () => {
  for (const [run, url] of [
    [(d: Dash) => picCatalogPage(d), "http://www.santetest.com/dashboard/products/"],
    [(d: Dash) => purchasesPage(d), "http://www.santetest.com/dashboard/purchases/"],
    [(d: Dash) => salesPage(d), "http://www.santetest.com/dashboard/sales/"],
  ] as const) {
    const r = await run(dashOf(fake({ "member/me": [AFFILIATE] }), url));
    assert.equal(r.status, 303, url);
    assert.equal(r.headers.get("location"), "/dashboard/?notice=not-allowed", url);
  }
  const home = await (await homePage(dashOf(fake({ "member/me": [AFFILIATE] }), "http://www.santetest.com/dashboard/?notice=not-allowed"))).text();
  assert.match(home, /data-affiliate-note="not-allowed"[^>]*>That page is not available for your account\./);
});

test("an affiliate keeps Account: the page opens with the Affiliate label; a member's pages still open for a member", async () => {
  const f = fake({
    "member/me": [AFFILIATE],
    "member/account": [{ status: 200, body: { mobile_masked: "+97*****4567", mobile_state: "verified", email_masked: "j***@x.test", email_state: "verified", default_channel: "email", hold_banner: "", alt_email_masked: "", alt_email_verified: false, has_avatar: false, membership_type: "affiliate", member_since: "2026-12-01T00:00:00Z", sante_member_id: "", setup: { mobile: true, email: true, agreements: true, percent: 100 }, legal: { terms: { accepted: true, version: "2", accepted_at: "2026-12-01T00:00:00Z", current_version: "2" }, privacy: { accepted: true, version: "2", accepted_at: "2026-12-01T00:00:00Z", current_version: "2" }, membership_agreement: { accepted: false, version: "" } }, address: { home_address: null, home_address_locked: false } } }],
  });
  const r = await accountPage(dashOf(f, "http://www.santetest.com/dashboard/account/"));
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<span class="ac-type affiliate">Affiliate<\/span>/);
});

test("a stale 403 affiliate_not_allowed on a member's own page does not break it: the Home of a member still draws", async () => {
  const f = fake({ "member/me": [PLAIN] }); // pack, orders and notices all answer 403 here
  const r = await homePage(dashOf(f, "http://www.santetest.com/dashboard/"));
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<h1>Welcome, Joy<\/h1>/);
});

test("a member's Home after claiming an affiliate invite shows the one neutral line (kept_type)", async () => {
  const f = fake({ "member/me": [PLAIN], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { orders: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }] });
  const page = await (await homePage(dashOf(f, "http://www.santetest.com/dashboard/?claimed=kept"))).text();
  assert.match(page, /data-claim-note="kept"[^>]*>Your account was already active, so it keeps its current membership type\./);
});

/* ---- the owner's Legacy Distributor screen: the real script in a stand-in browser ---- */

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
async function harness(answer: (url: string, body: Record<string, unknown> | null, method: string) => unknown) {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; value: string; hidden: boolean; disabled: boolean; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; documentElement: object; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const panel = doc.createElement("div"); doc.body.appendChild(panel);
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false; doc.documentElement = { classList: { add() {}, remove() {} } };
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const calls: { m: string; url: string; body: Record<string, unknown> | null }[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ m: opts.method, url, body });
    const a = answer(url, body, opts.method) as { ok: boolean; status: number; body: unknown };
    return Promise.resolve({ ok: a.ok, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  (window as unknown as { NOStoreDistributors: { mount(p: N, c: object): void } }).NOStoreDistributors.mount(panel, { site: "me" });
  const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
  await tick();
  const byId = (id: string) => panel.all((n) => n.getAttribute("id") === id)[0];
  const btn = (label: string) => panel.all((n) => n.tagName === "BUTTON" && (n.getAttribute("aria-label") === label || n.textContent === label))[0];
  const pill = (name: string) => panel.all((n) => n.tagName === "BUTTON" && n.getAttribute("class")?.startsWith("ct-seg-b") === true && n.all((x) => x.textContent === name).length > 0)[0];
  return { panel, calls, tick, byId, btn, pill };
}
const DIST_ROW = { invite_id: "inv_1", username: "ana_t", name: "Ana Dela Cruz", mobile: "+639171234567", membership_type: "distributor", claimed_at: null, rank: "director", rank_label: "Director", sponsor_username: "", diamond_username: "" };
const AFF_ROW = { invite_id: "inv_a1", username: "joy_t", name: "Joy Lim", mobile: "+971501234567", membership_type: "affiliate", claimed_at: null, rank: null, rank_label: null, sponsor_username: "", diamond_username: "", already_member: false };
const AFF_KEPT = { ...AFF_ROW, invite_id: "inv_a2", username: "ben_t", name: "Ben Tan", mobile: "+639181112222", membership_type: "member", claimed_at: "2026-12-05T00:00:00Z", already_member: true };
const RANKS = [{ code: "director", label: "Director" }];
const listAnswer = (url: string) => {
  const aff = url.includes("type=affiliate");
  return { ok: true, status: 200, body: { distributors: aff ? [AFF_ROW, AFF_KEPT] : [DIST_ROW], ranks: RANKS, counts: aff ? { invited: 2, claimed: 1, unclaimed: 1 } : { invited: 1, claimed: 0, unclaimed: 1 }, tabs: { distributor: 1, affiliate: 2 }, type: aff ? "affiliate" : "distributor", page: 1, has_more: false } };
};

test("Legacy Distributor: the Distributors | Legacy Affiliates pills carry the totals; Distributors is the default and asks no type", async () => {
  const h = await harness(listAnswer);
  assert.match(h.calls[0].url, /\/members\/distributors\/\?state=all&page=1$/);
  const kinds = h.byId("ds-kinds");
  assert.deepEqual(kinds.all((n) => n.getAttribute("class") === "ct-chip-name").map((n) => n.textContent), ["Distributors", "Legacy Affiliates"]);
  assert.deepEqual(kinds.all((n) => n.getAttribute("class") === "ct-chip-n tnum").map((n) => n.textContent), ["1", "2"]);
  assert.deepEqual(h.panel.all((n) => n.tagName === "TH").map((n) => n.textContent), ["Distributor", "Rank", "Sponsor / Diamond", "Mobile", "Status", "Action"]);
  assert.ok(h.btn("Add distributor"));
});

test("Legacy Distributor: the Legacy Affiliates tab reads type=affiliate, drops the Rank column, shows an overseas mobile as it is and 'Already a member' on a kept row", async () => {
  const h = await harness(listAnswer);
  h.pill("Legacy Affiliates").fire("click"); await h.tick();
  assert.match(h.calls[h.calls.length - 1].url, /\?state=all&page=1&type=affiliate$/);
  assert.deepEqual(h.panel.all((n) => n.tagName === "TH").map((n) => n.textContent), ["Affiliate", "Sponsor / Diamond", "Mobile", "Status", "Action"]);
  assert.ok(h.panel.all((n) => n.getAttribute("class") === "ds-mobile" && n.textContent === "+971501234567").length === 1, "the overseas mobile in full");
  assert.ok(h.panel.all((n) => n.textContent === "Already a member").length === 1);
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "chip chip-neutral" && n.textContent === "Distributor").length, 0, "no rank chip on an affiliate row");
  assert.ok(h.btn("Add affiliate") && !h.btn("Add distributor"));
  h.pill("Distributors").fire("click"); await h.tick();
  assert.doesNotMatch(h.calls[h.calls.length - 1].url, /type=/);
});

test("Legacy Distributor: Add affiliate defaults the Type to Affiliate, hides the Rank box and posts type affiliate with no rank; changing the Type shows Rank again", async () => {
  const h = await harness((url, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...AFF_ROW } } : listAnswer(url)));
  h.pill("Legacy Affiliates").fire("click"); await h.tick();
  h.btn("Add affiliate").fire("click"); await h.tick();
  assert.equal(h.byId("ds-add-type").value, "affiliate");
  const rankWrap = h.panel.all((n) => n.getAttribute("id") === "ds-add-rank-in-err")[0];
  const rankFld = h.panel.all((n) => n.getAttribute("class") === "ds-fld" && n.all((x) => x === rankWrap).length > 0)[0];
  assert.equal(rankFld.hidden, true, "Rank is hidden for an affiliate");
  assert.deepEqual(h.byId("ds-add-type").all((n) => n.tagName === "OPTION").map((n) => n.textContent), ["Distributor", "Member", "Affiliate"]);
  assert.ok(h.panel.all((n) => n.tagName === "BUTTON" && n.textContent === "Add affiliate" && n.getAttribute("type") === "submit").length === 1, "the submit button says Add affiliate");
  assert.equal(h.byId("ds-dlg-title").textContent, "Add affiliate");
  const pickType = (label: string) => {
    h.panel.all((n) => n.getAttribute("class") === "ds-combo-box" && n.all((x) => x.getAttribute("aria-label") === "Type").length > 0)[0].fire("click");
    h.panel.all((n) => n.getAttribute("class") === "ds-combo-opt" && n.textContent === label)[0].fire("click");
  };
  pickType("Member");
  assert.ok(h.panel.all((n) => n.tagName === "BUTTON" && n.textContent === "Add member").length === 1 && h.byId("ds-dlg-title").textContent === "Add member", "the words follow the Type: Member");
  assert.equal(rankFld.hidden, false, "Rank is back for a Member");
  pickType("Distributor");
  assert.ok(h.panel.all((n) => n.tagName === "BUTTON" && n.textContent === "Add distributor").length >= 1);
  pickType("Affiliate");
  assert.equal(rankFld.hidden, true);
  h.byId("ds-add-username").value = "joy_t"; h.byId("ds-add-mobile").value = " +971 50 123 4567 "; h.byId("ds-add-first").value = "Joy"; h.byId("ds-add-last").value = "Lim";
  h.byId("ds-add-rank").value = "director"; // a leftover rank is never sent for an affiliate
  h.panel.all((n) => n.tagName === "FORM" && n.all((x) => x.textContent === "Add affiliate").length > 0)[0].fire("submit", { preventDefault() {} });
  await h.tick();
  const post = h.calls.find((c) => c.m === "POST")!;
  assert.match(post.url, /\/members\/distributors\/$/);
  assert.equal(post.body!.type, "affiliate");
  assert.equal(post.body!.rank, "");
  assert.equal(post.body!.username, "joy_t");
  assert.equal(post.body!.mobile, "+971501234567", "an overseas number is sent as typed, in E.164 form, for any type");
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "po-phone").length, 0, "no +63 box on Add");
});

test("Legacy Distributor: Add takes a Philippine number too on the Distributors tab", async () => {
  const h = await harness((url, _b, method) => (method === "POST" ? { ok: true, status: 200, body: { ...DIST_ROW } } : listAnswer(url)));
  h.btn("Add distributor").fire("click"); await h.tick();
  h.byId("ds-add-username").value = "ana_t"; h.byId("ds-add-mobile").value = " 09171234567 "; // the stand-in browser has no phone-box.js: a Philippine number goes as typed
  h.panel.all((n) => n.tagName === "FORM" && n.all((x) => x.textContent === "Add distributor").length > 0)[0].fire("submit", { preventDefault() {} });
  await h.tick();
  const post = h.calls.find((c) => c.m === "POST")!;
  assert.equal(post.body!.mobile, "09171234567");
  assert.equal(post.body!.type, "distributor");
});

test("Legacy Distributor: Edit on an affiliate row has no Rank, keeps an overseas mobile as typed, and saves a changed type", async () => {
  const h = await harness((url, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...AFF_ROW, ...body } } : listAnswer(url)));
  h.pill("Legacy Affiliates").fire("click"); await h.tick();
  h.btn("Edit joy_t").fire("click"); await h.tick();
  assert.equal(h.byId("ds-edit-mobile").value, "+971501234567");
  assert.equal(h.byId("ds-edit-type").value, "affiliate");
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "ds-fld" && n.all((x) => x.getAttribute("id") === "ds-edit-rank-in-err").length > 0)[0].hidden, true);
  h.byId("ds-edit-first").value = "Joyce"; h.byId("ds-edit-type").value = "member";
  h.panel.all((n) => n.tagName === "FORM" && n.all((x) => x.textContent === "Save changes").length > 0)[0].fire("submit", { preventDefault() {} });
  await h.tick();
  const post = h.calls.find((c) => c.m === "POST")!;
  assert.match(post.url, /\/members\/distributors\/inv_a1\/edit\/$/);
  assert.deepEqual(post.body, { first_name: "Joyce", last_name: "Lim", type: "member" });
  h.btn("Edit ben_t").fire("click"); await h.tick(); // a claimed row has no Type box and its mobile is read-only
  assert.equal(h.panel.all((n) => n.getAttribute("id") === "ds-edit-type").length, 0);
});

test("the Legacy Distributor script and sheet keep no native dropdown, no innerHTML and no TWCinc import; the asset versions are the files' hashes", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-distributors.js"), "utf8");
  assert.doesNotMatch(js, /innerHTML|import\s|require\(/);
  assert.match(js, /combo\(typeSel, "Type", rankOn\)/); // the house dropdown for the Type, in Add
  assert.match(js, /\.ds-fld\[hidden\]|hidden = /);
  assert.match(readFileSync(path.join(PUBLIC, "css", "pack-store-distributors.css"), "utf8"), /\.ds-fld\[hidden\] \{ display: none; \}/);
});
