/* The January 2027 pack change (ClickUp z8uq9mywgt): 1 canister and a free shaker while the server says so, the 2-box pack otherwise. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { fetchPack, type Pack } from "../src/lib/django.ts";
import { checkoutGet, checkoutPost, OFFER_CHANGED_LINE, type Flow } from "../src/lib/checkout-flow.ts";
import { parseLinkPage } from "../src/lib/link-orders.ts";
import { parseOnboardingState } from "../src/lib/pack-api.ts";
import { returnPost } from "../src/lib/pack-pay-flow.ts";
import { packContext } from "../src/views/sante/pack-page.ts";
import { landingDocument, landingSeo } from "../src/views/sante/pack-landing.ts";
import { checkoutDocument, checkoutModel } from "../src/views/sante/pack-checkout.ts";
import { paidSummary, saleOf } from "../src/views/sante/pack-onboarding.ts";
import { upgradeSaleContent, upgradeSaleDocument } from "../src/views/sante/upgrade-sale.ts";
import { affiliateHomeBody } from "../src/views/sante/affiliate-home.ts";
import { referralLinksContent } from "../src/views/sante/partnership.ts";
import { EMPTY_HUB } from "../src/views/sante/partnership-config.ts";
import { quantityOf } from "../src/views/sante/member-home.ts";
import { twcBody } from "../src/lib/twc-route.ts";
import { homeModel } from "../src/views/sante/model.ts";
import { SITE } from "./site.ts";

const env = { apiBase: "http://api.test", secret: randomBytes(24).toString("hex") };
const NOW = new Date("2027-01-05T00:00:00Z");
const BOXES_ITEM = "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets";
const CAN_ITEM = "Santé Membership Package · 1 Canister with Stevia (200g) + FREE Shaker";
const CLOSED = { open: false, ends_at: "2027-01-01T00:00:00+08:00" };
const BASE: Pack = {
  price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" },
  payment_accounts: [{ id: "acct_1", kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Demo", account_number: "0012", has_qr: false }],
};
const OLD: Pack = { ...BASE, packages: [{ code: "regular", item: BOXES_ITEM, price_centavos: 148800, retail_centavos: null }], sale: CLOSED };
const BOXES: Pack = { ...OLD, contents: "boxes" };
const CANISTER: Pack = { ...BASE, contents: "canister_shaker", sale: CLOSED, packages: [{ code: "regular", item: CAN_ITEM, price_centavos: 148800, retail_centavos: 280000 }] };
const DECEMBER: Pack = {
  ...BASE, contents: "boxes", sale: { open: true, ends_at: "2027-01-01T00:00:00+08:00" },
  packages: [OLD.packages![0]!, { code: "sale_a", item: "Package A", price_centavos: 138800, retail_centavos: 222000 }, { code: "sale_b", item: "Package B", price_centavos: 168800, retail_centavos: 280000 }],
};

/* Words and pictures that belong to the 2-box pack or to December's offer. */
const TWO_BOX = /2 [Bb]oxes|2-box|Two boxes|20 [Ss]achets|per [Bb]ox|bundle-1\.webp|hero-nz-clean|order-summary-pack|upgrade-sale-share|sante-share|live4more-share|sante-membership-hero|₱1,388|DEC 1|December 31|OFFER ENDS|data-us-ends/;

const landing = (pack: Pack) => {
  const c = packContext(SITE, pack, NOW);
  return landingDocument(c).value + landingSeo(c, "www.santetest.com", pack).value + landingSeo(c, "www.live4moreonline.store", pack).value;
};
const checkout = (pack: Pack) => checkoutDocument(packContext(SITE, pack, NOW), checkoutModel({ submit_key: "k", accounts: [] })).value;
const upgrade = (pack: Pack, search = "") => upgradeSaleDocument(packContext(SITE, pack, NOW), pack, NOW, search, "www.santetest.com").value;
const twc = (canister: boolean) => (["home", "about", "why", "help"] as const)
  .map((p) => twcBody(p, { ...homeModel(SITE), member_base: "" }, { price: "₱1,488", checkout: "/c/", ...(canister ? { canister: true } : {}) }).value).join("");
const others = (canister: boolean) => [
  affiliateHomeBody({ first_name: "Ana", canister }).value, referralLinksContent({ ...EMPTY_HUB, referral_link: "https://a.test/?ref=x" }, canister).value, twc(canister),
].join("");

test("the pack read keeps `contents`; anything else reads as an older API", async () => {
  const read = (body: unknown) => fetchPack("a.test", env, () => Promise.resolve(Response.json(body)), () => {});
  assert.equal((await read(CANISTER))!.contents, "canister_shaker");
  assert.equal((await read(BOXES))!.contents, "boxes");
  assert.equal((await read(OLD))!.contents, undefined);
  assert.equal((await read({ ...OLD, contents: "jar" }))!.contents, undefined);
  assert.equal((await read({ ...BASE, contents: "canister_shaker" }))!.contents, "canister_shaker", "kept without the sale fields");
});

test("with \"boxes\" every page's words are today's, byte for byte, as with an older API", () => {
  assert.equal(landing(BOXES), landing(OLD));
  /* The only difference on the checkout is the two hidden fields that go back with the order. */
  const hidden = /<input type="hidden" name="(funnel|contents)" value="[a-z_]+">/g;
  assert.equal(checkout(BOXES).replace(hidden, ""), checkout(OLD));
  const page = landing(BOXES);
  for (const words of ["Get 2 Boxes &amp; Unlock My Discount", "for a total of 20 sachets.", "Get 2 Boxes. Unlock Your", "<h3 class=\"text-xl leading-tight font-bold text-primary-900\">2 Boxes</h3>"]) assert.ok(page.includes(words), words);
  for (const words of ["2 Boxes With Stevia &middot; 20 Sachets", "10 Individual 3g Sachets per Box"]) assert.ok(checkout(BOXES).includes(words), words);
  assert.doesNotMatch(page + checkout(BOXES) + others(false), /[Cc]anister|[Ss]haker|July 2027/);
});

test("with \"canister_shaker\" every page shows the canister and shaker, and nothing of the 2 boxes", () => {
  for (const [name, page] of [["landing", landing(CANISTER)], ["checkout", checkout(CANISTER)], ["upgrade", upgrade(CANISTER)], ["others", others(true)]] as const) {
    assert.doesNotMatch(page, TWO_BOX, name);
    assert.match(page, /[Cc]anister/, name);
    assert.match(page, /[Ss]haker/, name);
  }
  for (const page of [landing(CANISTER), checkout(CANISTER), upgrade(CANISTER)]) {
    assert.match(page, /Best before July 2027/);
    assert.match(page, /upgrade-package-b-640\.webp/);
    assert.match(page, /[Ww]hile [Ss]upplies [Ll]ast/);
  }
});

test("the Upgrade page: the sale's two packages in December, one offer card once the sale is over, the ended page from an older API", () => {
  const sale = upgradeSaleContent(packContext(SITE, DECEMBER, NOW), DECEMBER, NOW).value;
  assert.match(sale, /Membership Package A/);
  assert.match(sale, /data-us-ends/);
  for (const pack of [BOXES, CANISTER]) {
    const page = upgrade(pack, "?utm_source=fb");
    assert.match(page, /data-us-state="offer"/);
    assert.equal(page.match(/<article class="us-pkg"/g)?.length, 1);
    assert.ok(page.includes('href="/funnel/membership-pack/checkout/?funnel=upgrade_sale&amp;utm_source=fb"'));
    assert.doesNotMatch(page, /Package [AB]\b|data-us-ends|December|DEC 1|₱1,388|has ended|upgrade-sale-share/);
  }
  assert.match(upgrade(BOXES), /2 Boxes of Santé Barley 10&#x27;s|2 Boxes of Santé Barley 10&#39;s/);
  assert.doesNotMatch(upgrade(BOXES), /[Cc]anister of Santé Barley with Stevia \(200g\) \+|[Ss]haker|[Ww]hile supplies last/);
  assert.match(upgrade(OLD), /data-us-state="ended"/);
});

test("an order keeps its own contents on the onboarding summary, whatever is on offer now", () => {
  const state = (item: string, contents?: string) => parseOnboardingState({ step: "address", order_number: "SMP-1", package: "regular", item, price_centavos: 148800, ...(contents ? { contents } : {}) })!;
  assert.equal(saleOf(state(BOXES_ITEM)), null);
  assert.equal(saleOf(state(BOXES_ITEM, "boxes")), null);
  assert.equal(saleOf(state(CAN_ITEM, "boxes")), null, "the server's `contents` says, not the words of the item line");
  const can = saleOf(state(CAN_ITEM, "canister_shaker"))!;
  assert.equal(can.item, CAN_ITEM);
  const card = paidSummary(packContext(SITE, BOXES, NOW), "", can).value;
  assert.match(card, /upgrade-package-b-640/);
  assert.match(card, /Best before July 2027/);
  assert.doesNotMatch(card, TWO_BOX);
  assert.match(paidSummary(packContext(SITE, CANISTER, NOW), "", saleOf(state(BOXES_ITEM))).value, /order-summary-pack/);
});

test("the Home's short quantity and a link order read the canister", () => {
  const card = (name: string) => ({ headline: "", item_lines: [{ qty: 1, name }] }) as unknown as Parameters<typeof quantityOf>[0];
  assert.equal(quantityOf(card(CAN_ITEM)), "1 canister, free shaker");
  assert.equal(quantityOf(card(BOXES_ITEM)), "2 boxes, 20 sachets");
  const rows = parseLinkPage({ rows: [{ id: "1", number: "A", total: 148800, package: "regular", contents: "canister_shaker" }, { id: "2", number: "B", total: 148800, package: "regular" }] })!.rows;
  assert.deepEqual(rows.map((r) => r.contents), ["canister_shaker", undefined]);
});

/* ---- the checkout ---- */

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: FormData }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\?.*$/, "").replace(/\/$/, "");
    calls.push({ path: route, body: init?.body as FormData });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const URL0 = "http://www.santetest.com/funnel/membership-pack/checkout/";
const flowOf = (f: ReturnType<typeof fake>, pack: Pack, query = ""): Flow => ({
  site: SITE, pack, host: "demo.negosyotest.com", visitor_ip: "", token: "T".repeat(43), request: new Request(URL0 + query),
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, now: NOW,
});
const PLACE = { action: "place", submit_key: "k".repeat(16), pay_method: "direct", account_id: "acct_1" };
const PLACED = ok({ order_number: "SMP-1", replay: false, pay_url: "" });
const STATE = ok({ needs_code: false, mobile: "0917 123 4567", verified: true, expires_at: "2027-01-05T12:00:00Z" });

test("the checkout page carries what it showed and the funnel it was opened from", async () => {
  for (const [query, funnel] of [["", "pack_page"], ["?funnel=upgrade_sale", "upgrade_sale"], ["?funnel=nonsense", "pack_page"]]) {
    const page = await (await checkoutGet(flowOf(fake({ "checkout/state": [STATE] }), CANISTER, query))).text();
    assert.ok(page.includes(`<input type="hidden" name="funnel" value="${funnel}">`), query);
    assert.ok(page.includes('<input type="hidden" name="contents" value="canister_shaker">'), query);
  }
  const old = await (await checkoutGet(flowOf(fake({ "checkout/state": [STATE] }), OLD))).text();
  assert.doesNotMatch(old, /name="(funnel|contents)"/);
});

test("placing sends what the buyer was shown, not this server's later read; an older page or API sends none", async () => {
  const sent = async (pack: Pack, text: Record<string, string>) => {
    const f = fake({ "checkout/place": [PLACED] });
    await checkoutPost(flowOf(f, pack), { ...PLACE, ...text }, null);
    const body = f.calls[0]!.body;
    return [body.get("contents"), body.get("funnel")];
  };
  assert.deepEqual(await sent(CANISTER, { contents: "canister_shaker", funnel: "upgrade_sale" }), ["canister_shaker", "upgrade_sale"]);
  assert.deepEqual(await sent(BOXES, { contents: "canister_shaker", funnel: "pack_page" }), ["canister_shaker", "pack_page"], "the server decides");
  assert.deepEqual(await sent(CANISTER, {}), [null, "pack_page"], "an older page shows 2 boxes: it says nothing");
  assert.deepEqual(await sent(OLD, { contents: "boxes", funnel: "pack_page" }), [null, null]);
});

for (const [shown, now, fresh, words] of [
  ["canister_shaker", CANISTER, BOXES, "2 Boxes With Stevia"],
  ["boxes", BOXES, CANISTER, "1 Canister With Stevia"],
] as const) {
  test(`409 offer_changed (shown ${shown}): the offer is read again and shown, and nothing is placed again`, async () => {
    const f = fake({ "checkout/place": [{ status: 409, body: { error: { code: "offer_changed", message: "changed" } } }], pack: [ok(fresh)] });
    const response = await checkoutPost(flowOf(f, now), { ...PLACE, contents: shown, funnel: "upgrade_sale" }, null);
    assert.equal(response!.status, 200);
    const page = await response!.text();
    assert.ok(page.includes(OFFER_CHANGED_LINE));
    assert.ok(page.includes(words));
    assert.ok(page.includes(`name="contents" value="${fresh.contents}"`));
    assert.ok(page.includes('name="funnel" value="upgrade_sale"'));
    assert.deepEqual(f.calls.map((c) => c.path), ["checkout/place", "pack"]);
  });
}

test("a step redrawn after the offer changed says so", async () => {
  const f = fake({ "checkout/code/verify": [ok({ status: "verified" })], "checkout/state": [STATE] });
  const page = await (await checkoutPost(flowOf(f, BOXES), { action: "verify", code: "123456", contents: "canister_shaker" }, null))!.text();
  assert.ok(page.includes(OFFER_CHANGED_LINE));
});

/* ---- "Try again" on the pay-return page keeps the funnel the checkout came from ---- */

const XENDIT = { ...CANISTER, methods: { direct: false, xendit: true } };
const PAY = ok({ order_number: "SMP-1", replay: false, pay_url: "https://checkout.xendit.co/web/abc" });
const funnelCookie = async (funnel: string, o: { had?: boolean; pay_method?: string; pack?: Pack } = {}) => {
  const f = fake({ "checkout/place": [PAY] });
  const flow = flowOf(f, o.pack ?? XENDIT);
  if (o.had) flow.request = new Request(URL0, { headers: { cookie: "no_funnel=upgrade_sale" } });
  const response = await checkoutPost(flow, { ...PLACE, pay_method: o.pay_method ?? "xendit", contents: "canister_shaker", funnel }, null);
  return response!.headers.getSetCookie().filter((c) => c.startsWith("no_funnel="));
};

test("an online order from the Upgrade page is remembered for the return page; any other order forgets it", async () => {
  assert.deepEqual(await funnelCookie("upgrade_sale"), ["no_funnel=upgrade_sale; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax"]);
  assert.deepEqual(await funnelCookie("pack_page"), [], "nothing to forget: no new cookie");
  assert.deepEqual(await funnelCookie("pack_page", { had: true }), ["no_funnel=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"]);
  assert.deepEqual(await funnelCookie("upgrade_sale", { pack: { ...OLD, methods: { direct: false, xendit: true } } }), [], "an older API: as before");
  assert.deepEqual(await funnelCookie("upgrade_sale", { pay_method: "direct", pack: CANISTER }), [], "a bank transfer has no return page");
});

test("Try again opens the checkout of the funnel the order came from", async () => {
  for (const [cookie, want] of [["no_funnel=upgrade_sale", "?funnel=upgrade_sale"], ["", ""], ["no_funnel=nonsense", ""]]) {
    const f = fake({ "checkout/payment-status": [ok({ payment_status: "expired", via: "token", package: "regular", retry_ok: true, order_number: "SMP-1", pay_url: null })] });
    const response = await returnPost({ ...flowOf(f, CANISTER), request: new Request(`${URL0}return/`, { headers: cookie ? { cookie } : {} }) }, { action: "again" });
    assert.equal(response!.headers.get("location"), `/funnel/membership-pack/checkout/${want}`, cookie);
  }
});
