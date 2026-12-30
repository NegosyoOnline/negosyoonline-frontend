import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import nextConfig from "../next.config.ts";
import { createRequire } from "node:module";
import { checkoutGet, checkoutPost, type Flow } from "../src/lib/checkout-flow.ts";
import { fetchPack, saleOpen, type Pack } from "../src/lib/django.ts";
import { upgradeSaleContent, upgradeSaleDocument, remaining, attributionQuery, calcProfit, FAQ } from "../src/views/sante/upgrade-sale.ts";
import { packContext, footer, packDocument } from "../src/views/sante/pack-page.ts";
import { html } from "../src/lib/html.ts";
import { completedDocument, paidSummary, saleOf } from "../src/views/sante/pack-onboarding.ts";
import { parseOnboardingState } from "../src/lib/pack-api.ts";
import { checkoutDocument, checkoutModel } from "../src/views/sante/pack-checkout.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const NOW = new Date("2026-12-10T04:00:00Z");

const REGULAR = { code: "regular", item: "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets", price_centavos: 148800, retail_centavos: null };
const A = { code: "sale_a", item: "Package A · 3 Boxes Santé Barley 10's", price_centavos: 138800, retail_centavos: 222000 };
const B = { code: "sale_b", item: "Package B · 1 Canister with Stevia", price_centavos: 168800, retail_centavos: 280000 };
const BASE: Pack = {
  price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" },
  payment_accounts: [{ id: "acct_1", kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Demo", account_number: "0012", has_qr: false }],
};
const OPEN: Pack = { ...BASE, packages: [REGULAR, A, B], sale: { open: true, ends_at: "2026-12-31T15:59:59Z" } };
const ENDED: Pack = { ...BASE, packages: [REGULAR], sale: { open: false, ends_at: "2026-12-31T15:59:59Z" } };

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> | FormData }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    calls.push({ path: route, body: init.body instanceof FormData ? init.body : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const TOKEN = "T".repeat(43);
const URL0 = "http://www.santetest.com/funnel/membership-pack/checkout/";
function flowOf(f: ReturnType<typeof fake>, pack: Pack, query = "", over: Partial<Flow> = {}): Flow {
  return {
    site: SITE, pack, host: "demo.negosyotest.com", visitor_ip: "", token: "", request: new Request(URL0 + query),
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, now: NOW, ...over,
  };
}
const POSTED = {
  action: "contact", submit_key: "k".repeat(16), first_name: "Juan", last_name: "Dela Cruz", mobile: "917 123 4567", email: "juan@example.com",
  pay_method: "direct", enrollment_authorized: "1", agree: "1", account_id: "acct_1", sender_bank: "BDO", reference_number: "123",
  sender_first_name: "Juan", sender_last_name: "dela Cruz", sender_account_number: "999", amount_sent: "1,388.00", transferred_at: "2026-12-05T10:00",
};
const PROOF = () => new File([new Uint8Array(10)], "receipt.png", { type: "image/png" });
const text = (r: Response) => r.text();
const placeOf = (f: ReturnType<typeof fake>) => f.calls.find((c) => c.path === "checkout/place")?.body as FormData | undefined;

/* ---- the pack read ---- */

test("the pack read keeps packages and sale; a missing or malformed pair reads as regular only", async () => {
  const q = { log: () => {} };
  const f = (body: unknown) => (_u: string, _i: RequestInit) => Promise.resolve(Response.json(body));
  const open = await fetchPack("a.test", env, f(OPEN), q.log);
  assert.equal(saleOpen(open!), true);
  assert.equal(open!.price_centavos, 148800);
  const old = await fetchPack("a.test", env, f(BASE), q.log);
  assert.equal(old!.packages, undefined);
  assert.equal(saleOpen(old!), false, "an older backend: no sale");
  const bad = await fetchPack("a.test", env, f({ ...BASE, packages: [{ code: 1 }], sale: { open: true, ends_at: "x" } }), q.log);
  assert.notEqual(bad, null);
  assert.equal(saleOpen(bad!), false);
  const ended = await fetchPack("a.test", env, f(ENDED), q.log);
  assert.equal(saleOpen(ended!), false);
});

/* ---- the sale page ---- */

test("the sale page, open: Coach Ed's CRO spec, sections in his order, both packages, the server's end instant", () => {
  const raw = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  const page = raw.replace(/&#0?39;|&#x27;/g, "'");
  const order = ["FOR TWC AFFILIATES", "Santé Business Upgrade Sale", "Same Products. Same Customers.", "DOUBLE YOUR RETAIL PROFIT!",
    "Why settle for 20% when you can unlock a 40% gross retail margin by becoming a Santé Member?", "BECOME A SANTÉ MEMBER NOW", "Starting at <strong>₱1,388</strong>",
    "OFFER ENDS IN", "December 31, 2026, 11:59 PM Philippine Time",
    "Same Effort. Same Sale. Bigger Retail Profit.", "Choose Your Santé Membership Package", "One-Time Purchase. Lifetime Benefits.",
    "How Much More Could You Earn?", "Become a Santé Member in 3 Easy Steps", "Frequently Asked Questions",
    "Why Continue Earning 20% When You Can Earn More?", "SPECIAL OFFER ENDS", "DECEMBER 31"];
  let at = -1;
  for (const piece of order) {
    const i = page.indexOf(piece, at + 1);
    assert.ok(i > at, `${piece} (in order)`);
    at = i;
  }
  for (const t of ["3 Boxes of Santé Barley 10's", "1 Canister of Santé Barley with Stevia (200g)", "Membership Package A", "Membership Package B", "BEST VALUE",
    "₱2,220", "₱1,388", "YOU SAVE ₱832", "₱2,800", "₱1,688", "YOU SAVE ₱1,112", "GET PACKAGE A", "GET PACKAGE B", 'id="membership-packages"',
    "UPGRADE MY MEMBERSHIP", "UPGRADE NOW", "Starting at <strong>₱1,388</strong>", "Start for as low as ₱1,388!"]) assert.ok(page.includes(t), t);
  assert.equal(page.split("BEST VALUE").length - 1, 1, "one BEST VALUE badge");
  assert.ok(page.includes('href="/funnel/membership-pack/checkout/?package=sale_a"') && page.includes('href="/funnel/membership-pack/checkout/?package=sale_b"'));
  assert.ok(page.includes('data-us-ends="2026-12-31T15:59:59Z"'), "the countdown counts to sale.ends_at only");
  assert.ok(page.includes('href="#membership-packages"'), "the scroll CTAs");
  assert.equal(page.split("BECOME A SANTÉ MEMBER NOW").length - 1, 2, "hero and final CTA");
  assert.ok(!/P\.S\./.test(page), "no P.S.");
  assert.ok(!page.includes("Free shipping nationwide</h2>"), "no separate free-shipping card");
  assert.ok(!page.includes("<script"), "no inline script");
  assert.ok(!page.includes(' style="'), "no inline styles");
  assert.ok(page.includes('loading="eager"') && page.includes('fetchpriority="high"') && page.includes('loading="lazy"'));
  assert.ok(!/\b(cure|treat|diagnos)/i.test(page), "no health words");
});

test("the sale page says TWC Affiliates everywhere, never NegosyoOnline Affiliates", () => {
  for (const pack of [OPEN, ENDED]) {
    const page = upgradeSaleContent(packContext(SITE, pack, NOW), pack, NOW).value;
    assert.ok(/TWC AFFILIATES/.test(page));
    assert.ok(!/negosyoonline affiliates/i.test(page));
  }
});

test("the sale page's package links carry the visit's utm and click ids, and nothing else", () => {
  const search = "?utm_source=fb&utm_campaign=sale%20a&fbclid=AbC123&secret=1&package=sale_b";
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW, search).value;
  assert.ok(page.includes("?package=sale_a&amp;utm_source=fb&amp;utm_campaign=sale%20a&amp;fbclid=AbC123"));
  assert.ok(page.includes("?package=sale_b&amp;utm_source=fb"));
  assert.ok(!page.includes("secret=1"));
  assert.equal(attributionQuery("?x=1"), "");
  assert.equal(attributionQuery(""), "");
});

test("the FAQ is an accordion of the eight questions; the calculator renders Coach Ed's defaults without script", () => {
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value.replace(/&#0?39;|&#x27;/g, "'");
  assert.equal(FAQ.length, 8);
  assert.equal(page.split('<details class="us-q"').length - 1, 8);
  assert.ok(page.includes("or earlier if promotional stocks run out.") && page.includes("who are not yet Santé Members."));
  assert.ok(page.includes('value="10"') && page.includes('value="5"') && page.includes('max="100"') && page.includes('max="50"'));
  for (const t of ["₱21,400", "₱4,280", "₱8,560", "+₱4,280", "₱51,360"]) assert.ok(page.includes(t), t);
  assert.ok(page.includes('aria-live="polite"'));
  assert.ok(page.includes("Additional Annual Gross Profit: ₱51,360") && !page.includes("more a year"));
  assert.ok(page.includes("SRP: ₱740") && page.includes("SRP: ₱2,800") && !page.includes("(SRP"));
  assert.ok(page.includes("TWC Affiliate (20%)") && page.includes("Santé Member (40%)"));
  assert.deepEqual(calcProfit(10, 5), { sales: 21400, affiliate: 4280, member: 8560, extra: 4280, year: 51360 });
  assert.deepEqual(calcProfit(0, 0), { sales: 0, affiliate: 0, member: 0, extra: 0, year: 0 });
  assert.ok(page.includes("Illustrative calculation based on resale at full SRP, before selling expenses. Actual sales and earnings vary. Earnings are not guaranteed."));
});

test("the sale page's footer is the store's own profile and policy links, no test business", () => {
  const site = { ...SITE, business: { ...SITE.business, registered_name: "Acme Wellness Inc.", contact_email: "help@acme.test", contact_mobile: "09170000000" },
    policy_links: [{ label: "Terms & Conditions", path: "/terms-and-conditions/" }, { label: "Return & Refund Policy", path: "/return-and-refund-policy/" }] };
  const doc = upgradeSaleDocument(packContext(site, OPEN, NOW), OPEN, NOW).value;
  assert.ok(doc.includes("Acme Wellness Inc.") && doc.includes("help@acme.test") && doc.includes("/return-and-refund-policy/"));
  assert.ok(!/sale-test-store|Upgrade Sale Test Store/i.test(doc));
  const bare = upgradeSaleDocument(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  assert.ok(!bare.includes("Acme Wellness"));
});

test("the mobile sticky bar is on the open page only", () => {
  const open = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  assert.ok(open.includes("data-us-sticky") && open.includes("UPGRADE NOW"));
  const ended = upgradeSaleContent(packContext(SITE, ENDED, NOW), ENDED, NOW).value;
  assert.ok(!ended.includes("data-us-sticky") && !ended.includes("UPGRADE NOW") && !ended.includes("membership-packages"));
});

test("the sale page, ended (or an older backend): the ended words and the pack link, no package buttons", () => {
  for (const pack of [ENDED, BASE]) {
    const page = upgradeSaleContent(packContext(SITE, pack, NOW), pack, NOW).value;
    assert.ok(page.includes("The Santé Business Upgrade Sale has ended. Thank you!"));
    assert.ok(page.includes('href="/funnel/membership-pack/"') && page.includes("₱1,488.00"));
    assert.ok(!page.includes("package=sale") && !page.includes("data-us-buy") && !page.includes("data-us-ends"));
  }
});

test("the countdown arithmetic", () => {
  assert.deepEqual(remaining("2026-12-31T15:59:59Z", new Date("2026-12-31T15:58:58Z")), { d: 0, h: 0, m: 1, s: 1 });
  assert.deepEqual(remaining("2026-12-31T15:59:59Z", new Date("2026-12-31T16:00:00Z")), { d: 0, h: 0, m: 0, s: 0 });
});

/* ---- the checkout ---- */

test("regular checkout (no ?package=) is the regular page: no package card, no member ID, place form sends no package", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })], "checkout/state": [ok({ needs_code: false, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "PK-1", replay: false })],
  });
  const page = await text(await checkoutGet(flowOf(f, OPEN)));
  assert.ok(!page.includes("us-pick") && !page.includes("sante_member_id") && !page.includes('name="package"'));
  assert.ok(page.includes("Sant&eacute; Membership Package") && page.includes("2 Boxes With Stevia"));
  assert.ok(page.includes("₱1,488.00") && page.includes('placeholder="1,488.00"'));
  assert.equal((await checkoutPost(flowOf(f, OPEN), { ...POSTED, amount_sent: "1,488.00" }, PROOF()))?.status, 303);
  assert.equal(placeOf(f)?.has("package"), false);
  assert.equal(placeOf(f)?.has("sante_member_id"), false);
});

test("?package=sale_a: two switchable cards, the summary, amount and placeholder follow the package, no member ID box and no x3 badge", async () => {
  const f = fake({});
  const a = await text(await checkoutGet(flowOf(f, OPEN, "?package=sale_a")));
  assert.ok(a.includes('href="/funnel/membership-pack/checkout/?package=sale_a"') && a.includes('href="/funnel/membership-pack/checkout/?package=sale_b"'));
  assert.match(a, /us-pick-card is-chosen" href="[^"]*sale_a"/);
  assert.ok(a.includes("Package A · 3 Boxes Santé Barley 10") && a.includes("₱1,388.00") && a.includes('placeholder="1,388.00"') && !a.includes("₱1,488.00"));
  assert.ok(a.includes('name="package" value="sale_a"') && !a.includes("member ID") && !a.includes("sante_member_id") && !a.includes('maxlength="32"'));
  assert.ok(!a.includes("us-x3") && !a.includes("&times;3") && !a.includes("×3"), "no x3 badge in the pick cards or the summary");
  assert.ok(a.includes("upgrade-package-a-640.webp") && a.includes("for the three boxes of Package A"));
  const b = await text(await checkoutGet(flowOf(f, OPEN, "?package=sale_b")));
  assert.match(b, /us-pick-card is-chosen" href="[^"]*sale_b"/);
  assert.ok(b.includes("Package B · 1 Canister with Stevia") && b.includes("₱1,688.00") && b.includes('placeholder="1,688.00"'));
  assert.ok(!b.includes("member ID") && !b.includes("sante_member_id") && !b.includes("us-x3") && !b.includes("&times;3"));
});

test("the package reaches place, and no member ID is posted even if one is sent; first-time buyer posts contact and place in one", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })], "checkout/state": [ok({ needs_code: false, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "PK-9", replay: false })],
  });
  const r = await checkoutPost(flowOf(f, OPEN), { ...POSTED, package: "sale_b", sante_member_id: " SANTE12345 " }, PROOF());
  assert.equal(r?.status, 303);
  const form = placeOf(f)!;
  assert.equal(form.get("package"), "sale_b");
  assert.equal(form.has("sante_member_id"), false);
});

test("the package survives the code step: hidden in the code forms, then sent from the payment step", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })],
    "checkout/state": [ok({ needs_code: true, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/code/send": [ok({ status: "sent" })],
  });
  const code = await text((await checkoutPost(flowOf(f, OPEN), { ...POSTED, package: "sale_a" }, null))!);
  assert.ok(code.includes('name="package" value="sale_a"') && !code.includes("sante_member_id"));
  assert.equal(placeOf(f), undefined);
  const g = fake({
    "checkout/code/verify": [ok({ status: "verified" })],
    "checkout/state": [ok({ needs_code: true, mobile: "0917", verified: true, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "PK-8", replay: false })],
  });
  const pay = await text((await checkoutPost(flowOf(g, OPEN, "", { token: TOKEN }), { action: "verify", code: "123456", package: "sale_a" }, null))!);
  assert.ok(pay.includes('id="place-form"') && pay.includes('name="package" value="sale_a"') && !pay.includes("sante_member_id") && !pay.includes("member ID") && pay.includes("Send ₱1,388.00"));
  await checkoutPost(flowOf(g, OPEN, "", { token: TOKEN }), { action: "place", submit_key: "k".repeat(16), pay_method: "direct", package: "sale_a", account_id: "acct_1", sender_bank: "B", reference_number: "1", sender_first_name: "J", sender_last_name: "D", sender_account_number: "1", amount_sent: "1388", transferred_at: "x" }, PROOF());
  assert.equal(placeOf(g)?.get("package"), "sale_a");
  assert.equal(placeOf(g)?.has("sante_member_id"), false);
});

test("the sale ended: the 409 sale_ended shows the server's message with a pack link and stores nothing here", async () => {
  const words = "The Upgrade Sale ended on December 31. The Membership Pack is ₱1,488.";
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })], "checkout/state": [ok({ needs_code: false, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/place": [{ status: 409, body: { error: { code: "sale_ended", message: words } } }],
  });
  const page = await text((await checkoutPost(flowOf(f, OPEN), { ...POSTED, package: "sale_a" }, PROOF()))!);
  assert.ok(page.includes(words) && page.includes("data-sale-ended") && page.includes('href="/funnel/membership-pack/checkout/"'));
  assert.ok(page.includes("₱1,488.00") && !page.includes('name="package"'), "back on the regular pack");
});

test("sale closed before the post (this server's own read): nothing is placed at another price", async () => {
  const f = fake({});
  const r = await checkoutPost(flowOf(f, ENDED), { ...POSTED, package: "sale_a" }, PROOF());
  const page = await text(r!);
  assert.equal(f.calls.length, 0, "no call to Django");
  assert.ok(page.includes("data-sale-ended") && page.includes("The Upgrade Sale ended on December 31. The Membership Pack is ₱1,488.00."));
  const get = await text(await checkoutGet(flowOf(f, ENDED, "?package=sale_b")));
  assert.ok(get.includes("data-sale-ended") && !get.includes("us-pick-card"));
  const old = await text(await checkoutGet(flowOf(f, BASE, "?package=sale_a")));
  assert.ok(old.includes("data-sale-ended"), "an older backend has no sale");
});

test("an unknown package code is the regular checkout, not a sale", async () => {
  const f = fake({});
  const page = await text(await checkoutGet(flowOf(f, OPEN, "?package=whatever")));
  assert.ok(!page.includes("us-pick") && !page.includes("data-sale-ended") && page.includes("₱1,488.00"));
});

/* ---- the policy ---- */

test("the sale page gets the Pixel policy on its own path, not the default rule", async () => {
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const rules = ((await nextConfig.headers!()) as Rule[]).filter((r) => pathToRegexp(r.source).test("/funnel/upgrade-sale/"));
  assert.equal(rules.length, 1);
  assert.equal(rules[0].source.startsWith("/:path("), false);
  const csp = rules[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
  assert.match(csp, /script-src 'self' https:\/\/connect\.facebook\.net/);
  assert.doesNotMatch(csp, /frame-src/);
});

/* ---- fix round 1: back link and the order's own package on onboarding and completed ---- */

test("a sale checkout: the back link and the logo go to the Upgrade Sale; the regular checkout keeps the pack landing page", async () => {
  const f = fake({});
  const sale = await text(await checkoutGet(flowOf(f, OPEN, "?package=sale_a")));
  assert.match(sale, /<a href="\/funnel\/upgrade-sale\/" class="pp-co-back[^>]*>[\s\S]*?Back to the Upgrade Sale<\/a>/);
  assert.match(sale, /<a href="\/funnel\/upgrade-sale\/" class="pp-brandlink/);
  assert.ok(!sale.includes("Back to the Santé Membership Package") && !sale.includes("Back to the Sant&eacute; Membership Package"));
  const regular = await text(await checkoutGet(flowOf(f, OPEN)));
  assert.match(regular, /<a href="\/funnel\/membership-pack\/" class="pp-co-back/);
  assert.match(regular, /<a href="\/funnel\/membership-pack\/" class="pp-brandlink/);
  assert.ok(regular.includes("Back to the Sant&eacute; Membership Package"));
  const page = checkoutDocument(packContext(SITE, OPEN, NOW, A), checkoutModel({ accounts: [], package: A, sale_cards: [A, B] })).value;
  assert.ok(page.includes("Back to the Upgrade Sale"));
});

const OB = { step: "done", order_number: "PK-1", payment_verified: false };

test("onboarding state: package, item and price are read when sent; an older API reads as regular", () => {
  const sale = parseOnboardingState({ ...OB, package: "sale_a", item: A.item, price_centavos: 138800 })!;
  assert.deepEqual([sale.package, sale.item, sale.price_centavos], ["sale_a", A.item, 138800]);
  const old = parseOnboardingState(OB)!;
  assert.deepEqual([old.package, old.item, old.price_centavos], ["", "", null]);
  assert.equal(saleOf(old), null);
  assert.equal(saleOf(parseOnboardingState({ ...OB, package: "regular", item: "x", price_centavos: 148800 })!), null);
  assert.deepEqual(saleOf(sale), { code: "sale_a", item: A.item, price: "₱1,388.00" });
});

test("the paid summary shows the order's package: item line, picture without any x3 badge, and its price; regular is unchanged", () => {
  const c = packContext(SITE, OPEN, NOW);
  const a = paidSummary(c, "Bank or e-wallet transfer", { code: "sale_a", item: A.item, price: "₱1,388.00" }).value;
  assert.ok(a.includes("Package A · 3 Boxes Santé Barley 10") && a.includes("&times; 1"));
  assert.ok(a.includes("upgrade-package-a-640.webp") && !a.includes("us-x3") && !a.includes("&times;3") && !a.includes("×3"));
  assert.equal(a.split("₱1,388.00").length - 1, 2, "subtotal and total");
  assert.ok(!a.includes("₱1,488.00") && !a.includes("order-summary-pack"));
  const b = paidSummary(c, "", { code: "sale_b", item: B.item, price: "₱1,688.00" }).value;
  assert.ok(b.includes("upgrade-package-b-640.webp") && !b.includes("us-x3") && b.includes("₱1,688.00"));
  const regular = paidSummary(c, "").value;
  assert.ok(regular.includes("order-summary-pack-640.webp") && regular.includes("₱1,488.00") && !regular.includes("us-x3"));
});

test("the completed page of a sale order shows its package; without the fields it keeps today's regular view", () => {
  const c = packContext(SITE, OPEN, NOW);
  const sale = completedDocument(c, parseOnboardingState({ ...OB, package: "sale_b", item: B.item, price_centavos: 168800 })!).value;
  assert.ok(sale.includes("Package B · 1 Canister with Stevia") && sale.includes("₱1,688.00") && !sale.includes("₱1,488.00"));
  const old = completedDocument(c, parseOnboardingState(OB)!).value;
  assert.ok(old.includes("order-summary-pack-640.webp") && old.includes("₱1,488.00"));
});

test("light redesign: the badge, the countdown inside the hero, Ed's hero photograph, the aligned package cards", () => {
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value.replace(/&#0?39;|&#x27;/g, "'");
  assert.ok(page.includes("FOR TWC AFFILIATES &middot; <span class=\"us-nowrap\">DEC 1&ndash;31 ONLY</span>") && !page.includes("EXCLUSIVE"));
  assert.doesNotMatch(page, /dec 1\s*(?:&ndash;|–|-)\s*15\b|\bdec(?:ember|\.)?(?:\s|&nbsp;)+15\b|2026-12-15|2026-12-16T00:00/i, "no December 15 end date is left");
  const heroEnd = page.indexOf("</header>");
  const count = page.indexOf('data-us-ends=');
  assert.ok(count > 0 && count < heroEnd, "the countdown sits inside the hero");
  assert.ok(!page.includes("us-count-band"), "no separate countdown section");
  const img = /<img class="us-hero-img"[^>]*>/.exec(page)?.[0] ?? "";
  assert.ok(img.includes("sante-membership-hero-960.webp") && img.includes("sante-membership-hero-1536.webp"));
  assert.ok(img.includes('width="1472"') && img.includes('height="982"') && img.includes('loading="eager"') && img.includes('fetchpriority="high"'));
  assert.ok(img.includes("Santé Barley Powder 10's box and Santé Barley canister with Stevia"));
  const cards = page.split('<article class="us-pkg').slice(1);
  assert.equal(cards.length, 2);
  for (const c of cards) {
    const rows = ["us-pkg-tag", "us-pkg-body", "us-pkg-pic", "us-pkg-what", "us-retail", "us-promo", "us-save", "us-checks", "us-btn"].map((k) => c.indexOf(k));
    assert.ok(rows.every((i, n) => i > 0 && (n === 0 || i > rows[n - 1])), "the same rows, in order, in each card");
  }
  assert.equal(page.split('class="us-box ').length - 1, 3, "package A: three overlapped boxes");
  assert.ok(page.includes("us-duo") && page.indexOf("us-calc") < page.indexOf("us-how"), "calculator beside How it works");
});

test("the light footer and page class are the sale page's own: the regular pages' header, footer and body are unchanged", () => {
  const ctx = packContext(SITE, OPEN, NOW);
  const plain = packDocument(ctx, { title: "X", content: html`<p>x</p>` }).value;
  assert.ok(plain.includes('<body class="pp-pack">') && !plain.includes("us-light") && !plain.includes("us-foot-logo"));
  assert.ok(!footer(ctx).value.includes("us-foot-logo") && footer(ctx).value.includes('<div class="footer-inner">\n    '), "no logo markup, no empty wrapper, in any footer");
  const sale = upgradeSaleDocument(ctx, OPEN, NOW).value;
  assert.ok(sale.includes('<body class="pp-pack us-light">') && !sale.includes("us-foot-logo"), "no footer logo on the sale page");
  assert.equal(sale.split("<footer").length - 1, 1);
  assert.ok(sale.slice(sale.indexOf("<footer")).indexOf("navbar-logo") < 0, "the footer holds no logo image");
  assert.equal(sale.split('<div class="bg-[#03572d] text-white">').length, 2, "the announcement bar is the shared one");
});

test("final refinement: the new How it works button, the first FAQ open, one brushstroke, the three steps with their icons", () => {
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  const how = page.slice(page.indexOf('<section class="us-how"'), page.indexOf("</section>", page.indexOf('<section class="us-how"')));
  assert.ok(/<a class="us-btn us-how-cta" href="#membership-packages"[^>]*data-us-how-cta>CHOOSE MY MEMBERSHIP PACKAGE<\/a>/.test(how), "full-width yellow CTA, scrolls to the packages");
  assert.ok(page.includes('id="membership-packages"') && !how.includes("us-step-ico"), "round 9: number and text only, no step icons");
  const faq = page.split('<details class="us-q"').slice(1);
  assert.equal(faq.length, 8);
  assert.ok(faq[0].startsWith(" open>") && faq.slice(1).every((d) => d.startsWith("><summary>")), "only the first FAQ item is open");
  const h1 = page.slice(page.indexOf("<h1"), page.indexOf("</h1>"));
  assert.equal(h1.split("us-brush").length - 1, 1, "one brushstroke under the headline");
  assert.ok(h1.includes("DOUBLE YOUR RETAIL PROFIT!"));
});

test("round 9: the floating countdown pill, two-digit days, the hero support line", () => {
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  assert.ok(/<span class="us-count-pill" id="us-h-count"><svg[^>]*>.*<\/svg>OFFER ENDS IN<\/span>/.test(page), "the pill carries the calendar icon and the text");
  assert.ok(page.includes('aria-labelledby="us-h-count"') && !page.includes("us-count-title") && !page.includes("<h2 class=\"us-count"), "no internal heading, the pill names the group");
  const days = /<b data-us-d>(\d+)<\/b>/.exec(page)?.[1] ?? "";
  assert.equal(days, "21", "NOW is 21 days out: two digits");
  const later = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, new Date("2026-12-31T00:00:00Z")).value;
  assert.ok(/<b data-us-d>00<\/b>/.test(later));
  assert.ok(page.includes("December 31, 2026, 11:59 PM Philippine Time"));
  const js = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "upgrade-sale.js"), "utf8");
  assert.ok(js.includes("cells.d.textContent=pad("), "the tick pads the days too");
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "upgrade-sale.css"), "utf8");
  for (const c of ["#e1f1dd", "#e7f3e3", "#38794d", "#d5e5d3", "tabular-nums"]) assert.ok(css.toLowerCase().includes(c), c);
  const wrap = page.slice(page.indexOf('<div class="us-cta-wrap">'), page.indexOf("</div>", page.indexOf('<div class="us-cta-wrap">')));
  assert.ok(wrap.includes("data-us-hero-cta") && wrap.indexOf("BECOME A SANTÉ MEMBER NOW") < wrap.indexOf("us-from"), "button and support line share one wrapper");
  assert.ok(wrap.includes('<p class="us-from">Starting at <strong>₱1,388</strong> &middot; Free Shipping Nationwide</p>'));
});

test("round 9: comparison title, bottom copy, reassurance order, benefits subtitle, step copy", () => {
  const page = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value.replace(/&#0?39;|&#x27;/g, "'");
  const profit = page.slice(page.indexOf('<section class="us-section us-profit"'), page.indexOf("</section>", page.indexOf('<section class="us-section us-profit"')));
  assert.ok(profit.includes("<h3>Santé Barley Canister</h3>") && !profit.includes("with Stevia"), "the comparison title drops Stevia");
  assert.ok(page.includes("1 Canister of Santé Barley with Stevia (200g)"), "Stevia stays in the package text");
  for (const t of ["₱740", "₱148", "₱296", "₱2,800", "₱560", "₱1,120"]) assert.ok(profit.includes(t), t);
  const foot = [profit.indexOf("Same products. Twice the potential gross retail profit."), profit.indexOf("Make every retail sale count with your 40% lifetime product discount."), profit.indexOf("Gross profit examples are based on resale at SRP, before selling expenses.")];
  assert.ok(foot[0] > 0 && foot[1] > foot[0] && foot[2] > foot[1], "tagline, sales line, qualification");
  assert.ok(!profit.includes("Actual earnings depend on sales"));
  const r1 = page.indexOf("One-Time Purchase &middot; Secure Checkout &middot; Free Shipping Nationwide</p>");
  const r2 = page.indexOf("Both packages include the same Santé membership benefits. Choose the product you prefer.");
  assert.ok(page.indexOf('<div class="us-cards">') < r1 && r1 < r2 && r2 < page.indexOf('<section class="us-section us-benefits"'), "cards, trust line, then the secondary line");
  assert.ok(!page.includes("Simply choose the product you prefer"));
  assert.ok(page.includes("Enjoy lifetime benefits with no renewal fees or monthly purchase quotas.") && !page.includes("long-term membership benefits"));
  const how = page.slice(page.indexOf('<section class="us-how"'), page.indexOf("</section>", page.indexOf('<section class="us-how"')));
  assert.equal(how.split('<li class="us-step">').length, 4);
  for (const t of ["Choose Your Membership Package", "Select Package A or Package B. Both include the same lifetime membership benefits.", "Complete Your Payment", "Pay through our secure online checkout.",
    "Get Your Santé Membership", "Once your payment is verified, our team will register your Santé membership so you can start enjoying your lifetime benefits."]) assert.ok(how.includes(t), t);
  assert.ok(!how.includes("Step 1:") && how.split('<span class="us-step-n"').length === 4 && how.split('<div class="us-step-txt">').length === 4, "the same number-and-text row for every step");
});
