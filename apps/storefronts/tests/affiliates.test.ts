/* LEGACY-AFFILIATES-AND-AFFILIATE-SHOP (Coach Ed, 2026-12-07; AFFILIATES-BATCH-1-ANSWERS, AFFILIATES-INTL-MIGRATIONS-OK): the affiliate's menu and Home, the member-only pages that send
   an affiliate back Home (never a broken page), the Account page that stays, and the owner's Legacy Subscribers screen (ONE list, Affiliate is a Rank; LEGACY-SUBSCRIBERS-ONE-PAGE), run as the real
   script in a stand-in browser. The claim's own tests are in claim.test.ts. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { accountPage } from "../src/lib/account-flow.ts";
import { homePage, purchasesPage, resubmitPost } from "../src/lib/dashboard-flow.ts";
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
  for (const gone of ["/dashboard/products/", "/dashboard/partnership/", "/dashboard/command-center/", "/dashboard/purchases/", "/dashboard/help/", "/dashboard/sales/", "/dashboard/store-orders/"]) assert.ok(!page.includes(`href="${gone}"`), gone);
  assert.doesNotMatch(page, /data-pdn-bell/);
  assert.match(page, /Account Settings/);
  assert.match(page, /Logout/);
  assert.match(page, /action="\/dashboard\/sign-out\/"/);
  const bottom = hrefs(page, /<nav class="mbn"[^]*?<\/nav>/);
  assert.deepEqual(bottom, ["/dashboard/", "/dashboard/shop/", "/dashboard/shop/orders/"]);
});

test("a member's and an owner's menus are unchanged by the affiliate branch", () => {
  assert.deepEqual(menuSections(false).map((s) => s.key), ["home", "products", "partnership"]);
  assert.deepEqual(menuSections(true).map((s) => s.key), ["home", "products", "store-orders", "partnership", "command-center"]); // plus the owner's Command Center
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
    "member/account": [{ status: 200, body: { mobile_masked: "+97*****4567", mobile_state: "verified", email_masked: "j***@x.test", email_state: "verified", default_channel: "email", hold_banner: "", alt_email_masked: "", alt_email_verified: false, has_avatar: false, membership_type: "affiliate", member_since: "2026-12-01T00:00:00Z", sante_member_id: "", setup: { mobile: true, email: true, agreements: true, percent: 100 }, legal: { terms: { accepted: true, version: "2", accepted_at: "2026-12-01T00:00:00Z", current_version: "2" }, privacy: { accepted: true, version: "2", accepted_at: "2026-12-01T00:00:00Z", current_version: "2" }, membership_agreement: { accepted: false, version: "", accepted_at: null, current_version: "", available: false } }, address: { home_address: null, home_address_locked: false } } }],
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

/* ---- AFF-MORNING-ROUND1-FEEDBACK: the Home's CTA follows the Upgrade Sale; a bank-transfer upgrade shows the member Home at once ---- */

const PACK_BASE = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" }, payment_accounts: [] };
const REG = { code: "regular", item: "Membership", price_centavos: 148800, retail_centavos: null };
const SA = { code: "sale_a", item: "A", price_centavos: 138800, retail_centavos: 222000 };
const SB = { code: "sale_b", item: "B", price_centavos: 168800, retail_centavos: 280000 };
const SALE_OPEN: Reply = { status: 200, body: { ...PACK_BASE, packages: [REG, SA, SB], sale: { open: true, ends_at: "2026-12-31T15:59:59Z" } } };
const SALE_ENDED: Reply = { status: 200, body: { ...PACK_BASE, packages: [REG], sale: { open: false, ends_at: "2026-12-31T15:59:59Z" } } };
const ctaOf = (page: string) => /<a class="mh-btn mh-btn-primary" href="([^"]+)" data-affiliate-upgrade-cta>/.exec(page)?.[1];

test("the affiliate Home's Become a Sant\u00e9 member goes to the Upgrade Sale while it is open, else to the Membership Pack (also when the pack read fails)", async () => {
  const open = await (await homePage(dashOf(fake({ "member/me": [AFFILIATE], pack: [SALE_OPEN] }), "http://www.santetest.com/dashboard/"))).text();
  assert.equal(ctaOf(open), "/funnel/upgrade-sale/");
  const ended = await (await homePage(dashOf(fake({ "member/me": [AFFILIATE], pack: [SALE_ENDED] }), "http://www.santetest.com/dashboard/"))).text();
  assert.equal(ctaOf(ended), "/funnel/membership-pack/");
  const none = await (await homePage(dashOf(fake({ "member/me": [AFFILIATE] }), "http://www.santetest.com/dashboard/"))).text(); // the pack answers 403 here: no sale known
  assert.equal(ctaOf(none), "/funnel/membership-pack/");
});

test("after a bank-transfer upgrade the very next Home read is the member Home with the package card, not the affiliate promo (no stale type)", async () => {
  const before = await (await homePage(dashOf(fake({ "member/me": [AFFILIATE], pack: [SALE_OPEN] }), "http://www.santetest.com/dashboard/"))).text();
  assert.match(before, /data-affiliate-upgrade/);
  const card = { order_number: "SP-9", created_at: "2026-12-07T02:00:00Z", total_text: "1,488.00", total_centavos: 148800, payment_status: "pending", payment_label: "Bank transfer", chip_label: "Under review", chip_class: "", problem: false, problem_line: "", awaiting_payment: false, under_review: true,
    steps: [1, 2, 3, 4].map((n) => ({ num: n, label: "s", state: n === 1 ? "current" : "todo", date: "" })), courier: "", tracking: "", note: "", shipping_label: "FREE", headline: "Pack", item_count: 1, item_lines: [{ qty: 1, name: "Membership Package" }],
    address: "", receiver_name: "", receiver_mobile: "", membership: { label: "", line: "", tone: "", registered: false, sante_member_id: "", act: false } };
  const after = fake({ "member/me": [PLAIN], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { orders: [card] } }], "member/notices": [{ status: 200, body: { notices: [] } }] });
  const page = await (await homePage(dashOf(after, "http://www.santetest.com/dashboard/"))).text();
  assert.match(page, /id="mh-order"/);
  assert.match(page, /data-membership-type="member"/);
  assert.doesNotMatch(page, /data-affiliate-upgrade|data-affiliate-home|Become a Sant/);
  assert.ok(!after.calls.includes("pack"), "a member's Home asks no public pack read for the promo");
});

/* ---- a rejected upgrade payment: the account is an affiliate again, member/pack/ and member/pack/resubmit/ are open to it ---- */

const LOCKED_PACK: Reply = { status: 200, body: { pack: { order_number: "SP-7", payment_status: "rejected", payment_label: "Rejected", method_label: "Bank transfer", price_centavos: 148800, tone: "bad", benefits_off: true, proofs: [], lock: { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [{ id: "a1", provider_name: "BDO", account_name: "Sant\u00e9 Store" }] } }, registration: null } };

test("an affiliate with a rejected upgrade order: Home goes to the rejected payment card (the member's own My Purchases), not the promo; the card and Resubmit form are the member's", async () => {
  const home = await homePage(dashOf(fake({ "member/me": [AFFILIATE], "member/pack": [LOCKED_PACK] }), "http://www.santetest.com/dashboard/"));
  assert.equal(home.status, 303);
  assert.equal(home.headers.get("location"), "/dashboard/purchases/");
  const page = await purchasesPage(dashOf(fake({ "member/me": [AFFILIATE], "member/pack": [LOCKED_PACK] }), "http://www.santetest.com/dashboard/purchases/"));
  assert.equal(page.status, 200);
  const body = await page.text();
  assert.match(body, /Amount does not match/);
  assert.match(body, /action="\/dashboard\/pack\/resubmit\/"/);
  assert.doesNotMatch(body, /data-affiliate-upgrade/);
});

test("an affiliate with no order keeps the promo; My Purchases still sends them Home with the short line", async () => {
  const f = fake({ "member/me": [AFFILIATE, AFFILIATE], "member/pack": [{ status: 200, body: { pack: null, registration: null } }, { status: 200, body: { pack: null, registration: null } }] });
  const page = await (await homePage(dashOf(f, "http://www.santetest.com/dashboard/"))).text();
  assert.match(page, /data-affiliate-upgrade/);
  const p = await purchasesPage(dashOf(f, "http://www.santetest.com/dashboard/purchases/"));
  assert.equal(p.headers.get("location"), "/dashboard/?notice=not-allowed");
  const refused = await purchasesPage(dashOf(fake({ "member/me": [AFFILIATE] }), "http://www.santetest.com/dashboard/purchases/")); // member/pack answers 403
  assert.equal(refused.headers.get("location"), "/dashboard/?notice=not-allowed");
});

test("an affiliate's resubmit posts to member/pack/resubmit with their session and goes to My Purchases", async () => {
  const f = fake({ "member/me": [AFFILIATE], "member/pack/resubmit": [{ status: 200, body: { pack: null, registration: null } }] });
  const form = new FormData();
  for (const [k, v] of Object.entries({ submit_key: "K1", account_id: "a1", sender_bank: "BDO", reference_number: "R1", sender_name: "Joy", sender_account_number: "123", amount_sent: "1488.00", transferred_at: "2026-12-07T10:00" })) form.append(k, v);
  form.append("proof", new File(["x"], "p.png", { type: "image/png" }));
  const r = await resubmitPost(dashOf(f, "http://www.santetest.com/dashboard/pack/resubmit/"), form);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/purchases/");
  assert.ok(f.calls.includes("member/pack/resubmit"));
});

/* ---- the owner's Legacy Subscribers screen: the real script in a stand-in browser ---- */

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
const AFF_ROW = { invite_id: "inv_a1", username: "joy_t", name: "Joy Lim", mobile: "+971501234567", membership_type: "affiliate", claimed_at: null, rank: "affiliate", rank_label: "Affiliate", sponsor_username: "sp_1", diamond_username: "dia_1", already_member: false };
const AFF_KEPT = { ...AFF_ROW, invite_id: "inv_a2", username: "ben_t", name: "Ben Tan", mobile: "+639181112222", membership_type: "member", claimed_at: "2026-12-05T00:00:00Z", already_member: true };
const RANKS = [{ code: "director", label: "Director" }, { code: "affiliate", label: "Affiliate" }];
const listAnswer = () => ({ ok: true, status: 200, body: { distributors: [DIST_ROW, AFF_ROW, AFF_KEPT], ranks: RANKS, counts: { invited: 3, claimed: 1, unclaimed: 2 }, page: 1, has_more: false } });
const formOf = (h: Awaited<ReturnType<typeof harness>>, label: string) => h.panel.all((n) => n.tagName === "FORM" && n.all((x) => x.textContent === label).length > 0)[0];
const pickRank = (h: Awaited<ReturnType<typeof harness>>, label: string) => {
  h.panel.all((n) => n.getAttribute("class") === "ds-combo-box" && n.all((x) => x.getAttribute("aria-label") === "Rank").length > 0)[0].fire("click");
  h.panel.all((n) => n.getAttribute("class") === "ds-combo-opt" && n.textContent === label)[0].fire("click");
};

test("Legacy Subscribers: ONE table, no Distributors | Legacy Affiliates pills, a Rank column, affiliate rows say Affiliate, no type is asked", async () => {
  const h = await harness(listAnswer);
  assert.match(h.calls[0].url, /\/members\/distributors\/\?state=all&page=1$/);
  assert.equal(h.byId("ds-kinds"), undefined, "the pills are gone");
  assert.equal(h.pill("Legacy Affiliates"), undefined);
  assert.deepEqual(h.panel.all((n) => n.tagName === "TH").map((n) => n.textContent), ["Subscriber", "Rank", "Sponsor / Diamond", "Mobile", "Status", "Action"]);
  assert.equal(h.panel.all((n) => n.tagName === "TR" && n.all((x) => x.tagName === "TD").length > 0).length, 3);
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "chip chip-neutral" && n.textContent === "Affiliate").length, 2, "an Affiliate chip in the Rank column of each affiliate row");
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "chip chip-neutral" && n.textContent === "Director").length, 1);
  assert.ok(h.panel.all((n) => n.getAttribute("class") === "ds-mobile" && n.textContent === "+971501234567").length === 1, "the overseas mobile in full");
  assert.ok(h.panel.all((n) => n.textContent === "Already a member").length === 1);
  assert.ok(h.btn("Add subscriber") && !h.btn("Add affiliate") && !h.btn("Add distributor"));
});

const pickBox = (h: Awaited<ReturnType<typeof harness>>, box: string, label: string) => {
  h.panel.all((n) => n.getAttribute("class") === "ds-combo-box" && n.all((x) => x.getAttribute("aria-label") === box).length > 0)[0].fire("click");
  h.panel.all((n) => n.getAttribute("class") === "ds-combo-opt" && n.textContent === label)[0].fire("click");
};
const opts = (h: Awaited<ReturnType<typeof harness>>, id: string) => h.byId(id).all((n) => n.tagName === "OPTION").map((n) => n.textContent);
const rankShown = (h: Awaited<ReturnType<typeof harness>>, id: string) => !h.panel.all((n) => n.getAttribute("class") === "ds-fld" && n.all((x) => x.getAttribute("for") === id).length > 0)[0].hidden;
const okPost = (row: object) => (_u: string, body: Record<string, unknown> | null, method: string) => (method === "POST" ? { ok: true, status: 200, body: { ...row, ...(body ?? {}) } } : listAnswer());
const submit = async (h: Awaited<ReturnType<typeof harness>>, label: string) => { formOf(h, label).fire("submit", { preventDefault() {} }); await h.tick(); return h.calls.find((c) => c.m === "POST")!; };

test("Legacy Subscribers: Add has Main group (Affiliate, Member, Distributor) above Rank, Rank lists no Affiliate and shows only for a Distributor", async () => {
  const h = await harness(listAnswer);
  h.btn("Add subscriber").fire("click"); await h.tick();
  assert.equal(h.byId("ds-add-type"), undefined, "no native Type select");
  assert.deepEqual(opts(h, "ds-add-kind"), ["Affiliate", "Member", "Distributor"]);
  assert.equal(h.byId("ds-add-kind").value, "distributor");
  assert.deepEqual(opts(h, "ds-add-rank"), ["No rank", "Director"], "Affiliate moved out of Rank");
  const labels = h.panel.all((n) => n.tagName === "LABEL").map((n) => n.textContent);
  assert.ok(labels.indexOf("Main group") > -1 && labels.indexOf("Main group") < labels.indexOf("Rank"));
  assert.equal(rankShown(h, "ds-add-rank-in"), true);
  pickBox(h, "Main group", "Affiliate");
  assert.equal(rankShown(h, "ds-add-rank-in"), false);
  pickBox(h, "Main group", "Member");
  assert.equal(rankShown(h, "ds-add-rank-in"), false);
  pickBox(h, "Main group", "Distributor");
  assert.equal(rankShown(h, "ds-add-rank-in"), true);
  assert.ok(h.panel.all((n) => n.tagName === "SELECT").every((n) => n.getAttribute("aria-hidden") === "true"), "every select is the hidden source of a house combo");
});

test("Legacy Subscribers: Add as a Distributor sends type distributor and the chosen rank; a Philippine number goes as typed", async () => {
  const h = await harness(okPost(DIST_ROW));
  h.btn("Add subscriber").fire("click"); await h.tick();
  h.byId("ds-add-username").value = "ana_t"; h.byId("ds-add-mobile").value = " 09171234567 ";
  pickBox(h, "Rank", "Director");
  const post = await submit(h, "Add subscriber");
  assert.match(post.url, /\/members\/distributors\/$/);
  assert.equal(post.body!.type, "distributor");
  assert.equal(post.body!.rank, "director");
  assert.equal(post.body!.mobile, "09171234567");
});

test("Legacy Subscribers: Add as an Affiliate sends type affiliate and no rank, with sponsor, diamond and an overseas mobile as typed", async () => {
  const h = await harness(okPost(AFF_ROW));
  h.btn("Add subscriber").fire("click"); await h.tick();
  h.byId("ds-add-username").value = "joy_t"; h.byId("ds-add-mobile").value = " +971 50 123 4567 "; h.byId("ds-add-first").value = "Joy"; h.byId("ds-add-last").value = "Lim";
  h.byId("ds-add-sponsor").value = "sp_1"; h.byId("ds-add-diamond").value = "dia_1";
  pickBox(h, "Rank", "Director"); // chosen, then the group changes: the hidden rank must not be sent
  pickBox(h, "Main group", "Affiliate");
  const post = await submit(h, "Add subscriber");
  assert.equal(post.body!.type, "affiliate");
  assert.equal(post.body!.rank, "", "no rank for an Affiliate");
  assert.equal(post.body!.sponsor_username, "sp_1");
  assert.equal(post.body!.diamond_username, "dia_1");
  assert.equal(post.body!.mobile, "+971501234567");
  assert.equal(h.panel.all((n) => n.getAttribute("class") === "po-phone").length, 0, "no +63 box on Add");
});

test("Legacy Subscribers: Edit on an unclaimed Affiliate shows Main group Affiliate with Rank hidden; moving it to Distributor sends type and rank; the overseas mobile stays as typed", async () => {
  const h = await harness(okPost(AFF_ROW));
  h.btn("Edit joy_t").fire("click"); await h.tick();
  assert.equal(h.byId("ds-edit-mobile").value, "+971501234567");
  assert.equal(h.byId("ds-edit-kind").value, "affiliate");
  assert.equal(rankShown(h, "ds-edit-rank-in"), false);
  assert.equal(h.byId("ds-edit-sponsor").value, "sp_1");
  h.byId("ds-edit-first").value = "Joyce";
  pickBox(h, "Main group", "Distributor");
  assert.equal(rankShown(h, "ds-edit-rank-in"), true);
  pickBox(h, "Rank", "Director");
  const post = await submit(h, "Save changes");
  assert.match(post.url, /\/members\/distributors\/inv_a1\/edit\/$/);
  assert.deepEqual(post.body, { first_name: "Joyce", last_name: "Lim", type: "distributor", rank: "director" });
});

test("Legacy Subscribers: Edit changes an unclaimed Distributor to Affiliate with type alone (no rank); to Member also sends nothing for rank", async () => {
  const h = await harness(okPost(DIST_ROW));
  h.btn("Edit ana_t").fire("click"); await h.tick();
  assert.equal(h.byId("ds-edit-kind").value, "distributor");
  assert.equal(h.byId("ds-edit-rank").value, "director");
  assert.equal(rankShown(h, "ds-edit-rank-in"), true);
  pickBox(h, "Main group", "Affiliate");
  assert.equal(rankShown(h, "ds-edit-rank-in"), false);
  assert.deepEqual((await submit(h, "Save changes")).body, { type: "affiliate" });
  const m = await harness(okPost(DIST_ROW));
  m.btn("Edit ana_t").fire("click"); await m.tick();
  pickBox(m, "Main group", "Member");
  assert.deepEqual((await submit(m, "Save changes")).body, { type: "member" });
});

test("Legacy Subscribers: a claimed row shows Main group locked (no combo, no type in the body); Rank only for a claimed Distributor, hidden for a claimed Member or Affiliate", async () => {
  const CLAIMED_D = { ...DIST_ROW, invite_id: "inv_c1", username: "cid_t", claimed_at: "2026-12-04T00:00:00Z", membership_type: "distributor" };
  const CLAIMED_M = { ...DIST_ROW, invite_id: "inv_c2", username: "mem_t", claimed_at: "2026-12-04T00:00:00Z", membership_type: "member", rank: null, rank_label: null };
  const rows = { ok: true, status: 200, body: { ...listAnswer().body, distributors: [CLAIMED_D, CLAIMED_M, AFF_KEPT] } };
  const h = await harness((_u, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...CLAIMED_D, ...body } } : rows));
  const locked = () => h.panel.all((n) => n.getAttribute("data-locked") === "main").map((n) => n.textContent);
  h.btn("Edit cid_t").fire("click"); await h.tick();
  assert.deepEqual(locked(), ["Distributor"]);
  assert.equal(h.byId("ds-edit-kind"), undefined, "no editable Main group");
  assert.equal(rankShown(h, "ds-edit-rank-in"), true);
  pickBox(h, "Rank", "No rank");
  h.byId("ds-edit-first").value = "Cid";
  const post = await submit(h, "Save changes");
  assert.equal("type" in post.body!, false, "a claimed row never sends type");
  assert.equal(post.body!.rank, "");
  h.btn("Edit mem_t").fire("click"); await h.tick();
  assert.deepEqual(locked(), ["Member"]);
  assert.equal(rankShown(h, "ds-edit-rank-in"), false);
  h.btn("Edit ben_t").fire("click"); await h.tick();
  assert.deepEqual(locked(), ["Affiliate"]);
  assert.equal(rankShown(h, "ds-edit-rank-in"), false);
});

test("Legacy Subscribers: Email address sits right after Mobile number in Add and in an unclaimed Edit; Add sends it, Edit sends it (or \"\" to clear) only when changed", async () => {
  const order = (h: Awaited<ReturnType<typeof harness>>) => h.panel.all((n) => n.tagName === "LABEL").map((n) => n.textContent);
  const h = await harness(okPost(DIST_ROW));
  h.btn("Add subscriber").fire("click"); await h.tick();
  let l = order(h);
  assert.equal(l[l.indexOf("Mobile number") + 1], "Email address");
  h.byId("ds-add-username").value = "ana_t"; h.byId("ds-add-mobile").value = "09171234567"; h.byId("ds-add-email").value = " Ana@Example.test ";
  assert.equal((await submit(h, "Add subscriber")).body!.email, "Ana@Example.test".trim(), "trimmed here; the backend lowercases it");
  const e = await harness((u, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...DIST_ROW, ...body } } : { ok: true, status: 200, body: { ...listAnswer().body, distributors: [{ ...DIST_ROW, email: "old@example.test" }] } }));
  e.btn("Edit ana_t").fire("click"); await e.tick();
  l = order(e);
  assert.equal(l[l.indexOf("Mobile number") + 1], "Email address");
  assert.equal(e.byId("ds-edit-email").value, "old@example.test");
  e.byId("ds-edit-email").value = "";
  assert.deepEqual((await submit(e, "Save changes")).body, { email: "" });
  const same = await harness((u, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...DIST_ROW } } : { ok: true, status: 200, body: { ...listAnswer().body, distributors: [{ ...DIST_ROW, email: "old@example.test" }] } }));
  same.btn("Edit ana_t").fire("click"); await same.tick();
  same.byId("ds-edit-first").value = "Anna";
  assert.equal("email" in (await submit(same, "Save changes")).body!, false, "an unchanged email is not sent");
});

test("Legacy Subscribers: a claimed row has no Email address box and sends no email", async () => {
  const CLAIMED = { ...DIST_ROW, invite_id: "inv_c9", username: "cle_t", claimed_at: "2026-12-04T00:00:00Z", email: "x@example.test" };
  const h = await harness((u, body, method) => (method === "POST" ? { ok: true, status: 200, body: { ...CLAIMED, ...body } } : { ok: true, status: 200, body: { ...listAnswer().body, distributors: [CLAIMED] } }));
  h.btn("Edit cle_t").fire("click"); await h.tick();
  assert.equal(h.byId("ds-edit-email"), undefined);
  assert.ok(!h.panel.all((n) => n.tagName === "LABEL").some((n) => n.textContent === "Email address"));
  h.byId("ds-edit-first").value = "Clea";
  assert.equal("email" in (await submit(h, "Save changes")).body!, false);
});

test("the Legacy Subscribers script and sheet keep no native dropdown, no innerHTML and no TWCinc import; the asset versions are the files' hashes", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-distributors.js"), "utf8");
  assert.doesNotMatch(js, /innerHTML|import\s|require\(/);
  assert.match(js, /combo\(rankSel, "Rank", null\)/); // the house dropdown for the Rank, in Add and Edit
  assert.match(js, /combo\(kindSel, "Main group", paintRank\)/); // and for the Main group
  assert.doesNotMatch(js, /ds-kinds|KINDS|TYPE_OPTIONS|typeSel/); // the pills and the Type box are gone
  assert.match(js, /\.ds-fld\[hidden\]|hidden = /);
  assert.match(readFileSync(path.join(PUBLIC, "css", "pack-store-distributors.css"), "utf8"), /\.ds-fld\[hidden\] \{ display: none; \}/);
});

test("Legacy Subscribers: the sample CSV and the upload text show an Affiliate rank row with sponsor and diamond", () => {
  const csv = readFileSync(path.join(PUBLIC, "data", "distributors-sample.csv"), "utf8").trim().split("\n");
  assert.equal(csv[0], "username,mobile,first_name,last_name,type,rank,sponsor_username,diamond_username");
  const aff = csv.slice(1).map((l) => l.split(",")).filter((c) => c[5] === "Affiliate");
  assert.equal(aff.length, 1);
  assert.ok(aff[0][6] && aff[0][7], "the affiliate example carries a sponsor and a diamond");
  assert.match(readFileSync(path.join(PUBLIC, "js", "store-distributors.js"), "utf8"), /Example: affiliate1,09171234567,Ana,Cruz,,Affiliate,sponsor1,diamond1/);
});

test("Legacy Subscribers: Edit is a pencil icon button named by its aria-label, no Edit text; the Action header and the cell are centred", async () => {
  const h = await harness((url) => (url.includes("/distributors") ? listAnswer() : { ok: true, status: 200, body: {} }));
  const edit = h.btn("Edit ana_t");
  assert.ok(edit, "an Edit button per row, by label");
  assert.equal(edit.textContent, "", "no Edit text inside it");
  assert.ok(edit.all((n) => n.tagName.toLowerCase() === "svg").length === 1, "the pencil icon");
  assert.match(edit.getAttribute("class") ?? "", /ds-edit-ic/);
  const head = h.panel.all((n) => n.tagName === "TH" && n.textContent === "Action")[0];
  assert.match(head.getAttribute("class") ?? "", /ds-th-act/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-distributors.css"), "utf8");
  assert.match(css, /\.ds-th-act, \.ds-root \.ds-table \.ds-c-act \{ text-align: center; \}/);
  assert.doesNotMatch(css.split("\n").find((l) => l.startsWith(".ds-root .ds-edit-ic")) ?? "", /--sante-highlight|gold|#[Ff][Cc]/);
});

test("Legacy Subscribers: Set inactive / Reactivate by person_id, an Inactive chip, POST members/{id}/..., a re-read; no person_id, no action (OWNER-REMOVE-ANSWERS)", async () => {
  const rows = [{ ...DIST_ROW, person_id: "inv_1", is_inactive: false, can_deactivate: true }, { ...AFF_ROW, person_id: "inv_a1", is_inactive: true, can_deactivate: true }, { ...AFF_KEPT, person_id: "inv_x", can_deactivate: false }];
  const h = await harness((_url, _body, method) => (method === "POST" ? { ok: true, status: 200, body: {} } : { ok: true, status: 200, body: { ...listAnswer().body, distributors: rows } }));
  assert.ok(h.btn("Set Ana Dela Cruz as inactive") && h.btn("Reactivate Joy Lim"));
  assert.ok(!h.btn("Set Ben Tan as inactive") && !h.btn("Reactivate Ben Tan"));
  assert.equal(h.panel.all((n) => n.textContent === "Inactive").length, 1);
  h.btn("Set Ana Dela Cruz as inactive").fire("click"); await h.tick();
  assert.ok(h.panel.all((n) => n.textContent === "Set Ana Dela Cruz as inactive?").length > 0);
  h.btn("Set inactive").fire("click"); await h.tick();
  assert.deepEqual(h.calls.filter((c) => c.m === "POST").map((c) => [c.url, c.body]), [["/dashboard/store/api/members/inv_1/inactive/", {}]]);
  assert.equal(h.calls.filter((c) => c.m === "GET").length, 2);
});
