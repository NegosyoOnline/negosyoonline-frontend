import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import nextConfig from "../next.config.ts";
import { createRequire } from "node:module";
import { checkoutGet, checkoutPost, type Flow } from "../src/lib/checkout-flow.ts";
import { fetchPack, saleOpen, type Pack } from "../src/lib/django.ts";
import { upgradeSaleContent, remaining } from "../src/views/sante/upgrade-sale.ts";
import { packContext } from "../src/views/sante/pack-page.ts";
import { completedDocument, paidSummary, saleOf } from "../src/views/sante/pack-onboarding.ts";
import { parseOnboardingState } from "../src/lib/pack-api.ts";
import { checkoutDocument, checkoutModel } from "../src/views/sante/pack-checkout.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const NOW = new Date("2026-12-05T04:00:00Z");

const REGULAR = { code: "regular", item: "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets", price_centavos: 148800, retail_centavos: null };
const A = { code: "sale_a", item: "Package A · 3 Boxes Santé Barley 10's", price_centavos: 138800, retail_centavos: 222000 };
const B = { code: "sale_b", item: "Package B · 1 Canister with Stevia", price_centavos: 168800, retail_centavos: 280000 };
const BASE: Pack = {
  price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" },
  payment_accounts: [{ id: "acct_1", kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Demo", account_number: "0012", has_qr: false }],
};
const OPEN: Pack = { ...BASE, packages: [REGULAR, A, B], sale: { open: true, ends_at: "2026-12-10T15:59:59Z" } };
const ENDED: Pack = { ...BASE, packages: [REGULAR], sale: { open: false, ends_at: "2026-12-10T15:59:59Z" } };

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

test("the sale page, open: the CMO's copy and order, both packages, the server's end instant, no forbidden words", () => {
  const raw = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  const page = raw.replace(/&#0?39;|&#x27;/g, "'");
  const order = ["FOR NEGOSYOONLINE AFFILIATES", "Santé Business Upgrade Sale", "double your retail profit", "You already share Santé Barley", "Affiliate / Basic",
    "Same products. Double the retail profit.", "Package A: 3 boxes Santé Barley 10's", "Package B: 1 canister Santé Barley with Stevia", "Free shipping nationwide</h2>",
    "The sale ends Dec 10, 11:59 PM (Philippine time).", "P.S. The sale ends Dec 10, 11:59 PM.", "Prices in PHP. Sale runs Dec 1"];
  let at = -1;
  for (const piece of order) {
    const i = page.indexOf(piece, at + 1);
    assert.ok(i > at, `${piece} (in order)`);
    at = i;
  }
  assert.equal(page.split("Upgrade to Santé Membership now").length - 1, 2, "the CTA after the packages and at the bottom");
  assert.ok(page.includes("&#8369;1,388") || page.includes("₱1,388"));
  for (const t of ["₱2,220", "₱832", "₱1,688", "₱2,800", "₱1,112"]) assert.ok(page.includes(t), t);
  assert.ok(page.includes('href="/funnel/membership-pack/checkout/?package=sale_a"') && page.includes('href="/funnel/membership-pack/checkout/?package=sale_b"'));
  assert.ok(page.includes('data-us-ends="2026-12-10T15:59:59Z"'), "the countdown counts to sale.ends_at only");
  assert.ok(page.includes("Either package completes your upgrade. After your payment is verified, the store completes your Santé membership registration."));
  assert.ok(!/eligible|qualif|TO_CONFIRM/i.test(page), "no qualifier words");
  assert.ok(!/earn ₱|cure|treat|diagnos/i.test(page), "no income line, no health words");
  assert.ok(!page.includes("<script"), "no inline script");
});

test("the sale page, ended (or an older backend): the ended words and the pack link, no package buttons", () => {
  for (const pack of [ENDED, BASE]) {
    const page = upgradeSaleContent(packContext(SITE, pack, NOW), pack, NOW).value;
    assert.ok(page.includes("The Santé Business Upgrade Sale has ended. Thank you!"));
    assert.ok(page.includes('href="/funnel/membership-pack/landing-page/"') && page.includes("₱1,488.00"));
    assert.ok(!page.includes("package=sale") && !page.includes("data-us-buy") && !page.includes("data-us-ends"));
  }
});

test("the countdown arithmetic", () => {
  assert.deepEqual(remaining("2026-12-10T15:59:59Z", new Date("2026-12-10T15:58:58Z")), { d: 0, h: 0, m: 1, s: 1 });
  assert.deepEqual(remaining("2026-12-10T15:59:59Z", new Date("2026-12-11T00:00:00Z")), { d: 0, h: 0, m: 0, s: 0 });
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

test("?package=sale_a: two switchable cards, the summary, amount and placeholder follow the package, the member ID box is there", async () => {
  const f = fake({});
  const a = await text(await checkoutGet(flowOf(f, OPEN, "?package=sale_a")));
  assert.ok(a.includes('href="/funnel/membership-pack/checkout/?package=sale_a"') && a.includes('href="/funnel/membership-pack/checkout/?package=sale_b"'));
  assert.match(a, /us-pick-card is-chosen" href="[^"]*sale_a"/);
  assert.ok(a.includes("Package A · 3 Boxes Santé Barley 10") && a.includes("₱1,388.00") && a.includes('placeholder="1,388.00"') && !a.includes("₱1,488.00"));
  assert.ok(a.includes('name="package" value="sale_a"') && a.includes("Your Santé member ID (if you have one)") && a.includes('maxlength="32"'));
  const b = await text(await checkoutGet(flowOf(f, OPEN, "?package=sale_b")));
  assert.match(b, /us-pick-card is-chosen" href="[^"]*sale_b"/);
  assert.ok(b.includes("Package B · 1 Canister with Stevia") && b.includes("₱1,688.00") && b.includes('placeholder="1,688.00"'));
});

test("the package and member ID reach place; first-time buyer posts contact and place in one", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })], "checkout/state": [ok({ needs_code: false, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "PK-9", replay: false })],
  });
  const r = await checkoutPost(flowOf(f, OPEN), { ...POSTED, package: "sale_b", sante_member_id: " SANTE12345 " }, PROOF());
  assert.equal(r?.status, 303);
  const form = placeOf(f)!;
  assert.equal(form.get("package"), "sale_b");
  assert.equal(form.get("sante_member_id"), "SANTE12345");
});

test("the package survives the code step: hidden in the code forms, then sent from the payment step", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })],
    "checkout/state": [ok({ needs_code: true, mobile: "0917", verified: false, expires_at: "x" })],
    "checkout/code/send": [ok({ status: "sent" })],
  });
  const code = await text((await checkoutPost(flowOf(f, OPEN), { ...POSTED, package: "sale_a", sante_member_id: "M1" }, null))!);
  assert.ok(code.includes('name="package" value="sale_a"') && code.includes('name="sante_member_id" value="M1"'));
  assert.equal(placeOf(f), undefined);
  const g = fake({
    "checkout/code/verify": [ok({ status: "verified" })],
    "checkout/state": [ok({ needs_code: true, mobile: "0917", verified: true, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "PK-8", replay: false })],
  });
  const pay = await text((await checkoutPost(flowOf(g, OPEN, "", { token: TOKEN }), { action: "verify", code: "123456", package: "sale_a", sante_member_id: "M1" }, null))!);
  assert.ok(pay.includes('id="place-form"') && pay.includes('name="package" value="sale_a"') && pay.includes('name="sante_member_id" value="M1"') && pay.includes("Send ₱1,388.00"));
  await checkoutPost(flowOf(g, OPEN, "", { token: TOKEN }), { action: "place", submit_key: "k".repeat(16), pay_method: "direct", package: "sale_a", sante_member_id: "M1", account_id: "acct_1", sender_bank: "B", reference_number: "1", sender_first_name: "J", sender_last_name: "D", sender_account_number: "1", amount_sent: "1388", transferred_at: "x" }, PROOF());
  assert.equal(placeOf(g)?.get("package"), "sale_a");
  assert.equal(placeOf(g)?.get("sante_member_id"), "M1");
});

test("the sale ended: the 409 sale_ended shows the server's message with a pack link and stores nothing here", async () => {
  const words = "The Upgrade Sale ended on December 10. The Membership Pack is ₱1,488.";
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
  assert.ok(page.includes("data-sale-ended") && page.includes("The Upgrade Sale ended on December 10. The Membership Pack is ₱1,488.00."));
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
  assert.match(regular, /<a href="\/funnel\/membership-pack\/landing-page\/" class="pp-co-back/);
  assert.match(regular, /<a href="\/funnel\/membership-pack\/landing-page\/" class="pp-brandlink/);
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

test("the paid summary shows the order's package: item line, picture with the x3 badge for A, and its price; regular is unchanged", () => {
  const c = packContext(SITE, OPEN, NOW);
  const a = paidSummary(c, "Bank or e-wallet transfer", { code: "sale_a", item: A.item, price: "₱1,388.00" }).value;
  assert.ok(a.includes("Package A · 3 Boxes Santé Barley 10") && a.includes("&times; 1"));
  assert.ok(a.includes("upgrade-package-a-640.webp") && a.includes("us-x3"));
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

test("the sale page's fine line is followed by the store's Terms and Privacy links, only where the store has the page", () => {
  const both = { ...SITE, policy_links: [{ label: "Terms & Conditions", path: "/terms-and-conditions/" }, { label: "Privacy & Cookie Policy", path: "/privacy-policy/" }] };
  const page = upgradeSaleContent(packContext(both, OPEN, NOW), OPEN, NOW).value;
  assert.ok(page.includes('href="/terms-and-conditions/"') && page.includes("Website Terms &amp; Conditions"));
  assert.ok(page.includes('href="/privacy-policy/"') && page.includes("Privacy &amp; Cookies Policy"));
  assert.ok(page.indexOf("us-fine") < page.indexOf("us-legal"));
  const onlyPrivacy = upgradeSaleContent(packContext({ ...SITE, policy_links: [both.policy_links[1]!] }, OPEN, NOW), OPEN, NOW).value;
  assert.ok(onlyPrivacy.includes("/privacy-policy/") && !onlyPrivacy.includes("Website Terms"));
  const none = upgradeSaleContent(packContext(SITE, OPEN, NOW), OPEN, NOW).value;
  assert.ok(!none.includes("us-legal") && !none.includes("Website Terms") && !none.includes("Privacy &amp; Cookies"));
  assert.ok(none.includes('<span class="us-nowrap">DEC 1&ndash;10 ONLY</span>'));
});
