/* The January 2027 pack change (ClickUp z8uq9mywgt): 1 canister and a free shaker while the server says so, the 2-box pack otherwise. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fetchPack, type Pack } from "../src/lib/django.ts";
import { checkoutGet, checkoutPost, type Flow } from "../src/lib/checkout-flow.ts";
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

const REF = "eyJvIjoicGtvX2FiYzEyMyIsInMiOjF9:1tAbCd:" + "s".repeat(43);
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

/* The Upgrade page's profit comparison shows one canister on its own, as a product to resell, not as the package. */
const packOnly = (page: string) => page.replace(/<span class="us-pc-img">.*?<\/span>/g, "");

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

test("with \"boxes\" every page's words are today's, byte for byte, as with an older API, but for the checkout's phone line from January", () => {
  assert.equal(landing(BOXES), landing(OLD));
  /* The only differences on the checkout are the two hidden fields that go back with the order and, the sale over, the pack in words for phones. */
  const hidden = /<input type="hidden" name="(funnel|contents)" value="[a-z_]+">/g;
  const line = '<p class="text-sm font-semibold text-ink-700 desk:hidden" data-your-package>Your package: 2 Boxes With Stevia · 20 Sachets</p>';
  assert.equal(checkout(BOXES).replace(hidden, "").replace(line, ""), checkout(OLD));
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
    assert.match(page, /sante-canister-shaker-640\.webp/);
    assert.doesNotMatch(packOnly(page), /upgrade-package-b/);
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

test("the Upgrade page's 2-box photograph is not enlarged out of its column; the canister and shaker are not enlarged either, December's are as they were", () => {
  assert.match(upgrade(BOXES), /<div class="us-pkg-pic us-pkg-pic-boxes"><img [^>]*order-summary-pack/);
  assert.match(upgrade(CANISTER), /<div class="us-pkg-pic us-pkg-pic-pair"><img [^>]*sante-canister-shaker/);
  assert.doesNotMatch(upgrade(CANISTER) + upgrade(DECEMBER), /us-pkg-pic-boxes/);
  assert.doesNotMatch(upgrade(BOXES) + upgrade(DECEMBER), /us-pkg-pic-pair/);
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "upgrade-sale.css"), "utf8");
  const enlarge = css.indexOf(".us-pkg-pic:not(.us-pkg-pic-a) img { transform: scale(1.2);");
  const reset = css.indexOf(".us-pkg-pic.us-pkg-pic-boxes img { transform: none; }");
  assert.ok(enlarge > 0 && reset > enlarge, "the reset has the same weight as the enlarging rule and comes after it");
  assert.ok(css.indexOf(".us-pkg-pic.us-pkg-pic-pair img { transform: none; }") > enlarge);
  assert.equal(css.split("scale(1.2)").length, 2, "no other rule enlarges the picture");
});

test("an order keeps its own contents on the onboarding summary, whatever is on offer now", () => {
  const state = (item: string, contents?: string) => parseOnboardingState({ step: "address", order_number: "SMP-1", package: "regular", item, price_centavos: 148800, ...(contents ? { contents } : {}) })!;
  assert.equal(saleOf(state(BOXES_ITEM)), null);
  assert.equal(saleOf(state(BOXES_ITEM, "boxes")), null);
  assert.equal(saleOf(state(CAN_ITEM, "boxes")), null, "the server's `contents` says, not the words of the item line");
  const can = saleOf(state(CAN_ITEM, "canister_shaker"))!;
  assert.equal(can.item, CAN_ITEM);
  const card = paidSummary(packContext(SITE, BOXES, NOW), "", can).value;
  assert.match(card, /sante-canister-shaker-640/);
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

/* ---- the picture: the canister pack shows the real shaker beside the canister, the 2-box pack never ---- */

const PAIR = /sante-canister-shaker-(640|960)\.webp/;
const PAIR_ALT = "A 200g canister of Santé Barley Powder with Stevia and a Santé Barley shaker";
/** Every picture of the pack a buyer can be shown, as each page draws it. */
const views = (pack: Pack, contents: string) => {
  const c = packContext(SITE, pack, NOW);
  const item = contents === "boxes" ? BOXES_ITEM : CAN_ITEM;
  const state = parseOnboardingState({ step: "address", order_number: "SMP-1", package: "regular", item, price_centavos: 148800, contents })!;
  return { landing: landingDocument(c).value, seo: landingSeo(c, "www.santetest.com", pack).value, upgrade: upgrade(pack), checkout: checkout(pack), summary: paidSummary(c, "", saleOf(state)).value };
};
const images = (html: string) => [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);

test("every canister view shows the canister and shaker together, in the picture and in its words", () => {
  const can = views(CANISTER, "canister_shaker");
  for (const [name, page, count] of [["landing", can.landing, 3], ["upgrade", can.upgrade, 2], ["checkout", can.checkout, 1], ["summary", can.summary, 1]] as const) {
    const shown = images(page).filter((tag) => PAIR.test(tag));
    assert.equal(shown.length, count, name);
    for (const tag of shown) assert.ok(tag.includes(`alt="${PAIR_ALT}"`) || tag.includes('alt=""'), tag);
    assert.doesNotMatch(packOnly(page), /upgrade-package-b/, name);
  }
  assert.match(can.seo, /"image":[^}]*sante-canister-shaker-960\.webp/);
});

test("no 2-box view has the canister and shaker picture or says shaker", () => {
  for (const pack of [BOXES, OLD]) {
    for (const [name, page] of Object.entries(views(pack, "boxes"))) assert.doesNotMatch(page, /sante-canister-shaker|[Ss]haker/, name);
  }
});

test("December's Package B card keeps the plain canister picture", () => {
  const sale = upgradeSaleContent(packContext(SITE, DECEMBER, NOW), DECEMBER, NOW).value;
  assert.match(sale, /upgrade-package-b-960\.webp/);
  assert.doesNotMatch(sale, /sante-canister-shaker|[Ss]haker/);
});

test("the share image shows the shaker too for the canister pack; the 2-box pack's is as it was", () => {
  const shares = (page: string) => [...page.matchAll(/<meta (?:property|name)="(?:og|twitter):image" content="([^"?]*)/g)].map((m) => m[1]!.split("/").pop());
  const hosts = ["www.santetest.com", "www.live4moreonline.store"];
  const seo = (pack: Pack, host: string) => landingSeo(packContext(SITE, pack, NOW), host, pack).value;
  const shared = (pack: Pack) => upgradeSaleDocument(packContext(SITE, pack, NOW), pack, NOW, "", "www.santetest.com").value;
  const file = "sante-canister-shaker-share-1200x630.jpg";
  for (const page of [...hosts.map((h) => seo(CANISTER, h)), shared(CANISTER)]) assert.deepEqual(shares(page), [file, file]);
  for (const pack of [BOXES, OLD]) for (const host of hosts) assert.deepEqual(shares(seo(pack, host)), shares(seo(OLD, host)));
  assert.deepEqual(shares(seo(BOXES, hosts[0]!)), ["sante-share-1200x630.jpg", "sante-share-1200x630.jpg"]);
  assert.deepEqual(shares(seo(BOXES, hosts[1]!)), ["live4more-share-1200x630.jpg", "live4more-share-1200x630.jpg"]);
  assert.deepEqual(shares(shared(BOXES)), ["sante-share-1200x630.jpg", "sante-share-1200x630.jpg"]);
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

/* ---- no silent switch: a buyer is never moved between the canister and the boxes without being told, on any screen size ---- */

type Contents = "boxes" | "canister_shaker";
const PACKS: Record<Contents, Pack> = { boxes: BOXES, canister_shaker: CANISTER };
const NOTICE: Record<Contents, string> = {
  boxes: "Our package offer changed. It is now 2 Boxes With Stevia, at the same price. Please review it before you pay.",
  canister_shaker: "Our package offer changed. It is now 1 Canister with Stevia (200g) + FREE Shaker, at the same price. Please review it before you pay.",
};
const YOURS: Record<Contents, string> = {
  boxes: "Your package: 2 Boxes With Stevia · 20 Sachets",
  canister_shaker: "Your package: 1 Canister with Stevia (200g) + FREE Shaker. While supplies last. Best before July 2027.",
};
/** The page as a phone or tablet shows it: without the desktop-only summary aside. */
const phone = (page: string) => page.replace(/<aside[\s\S]*?<\/aside>/g, "");
const hiddenContents = (page: string) => [...page.matchAll(/name="contents" value="([a-z_]*)"/g)].map((m) => m[1]!);
const CONTACT = { action: "contact", agree: "1", first_name: "Ana", last_name: "Cruz", mobile: "9171234567", email: "a@b.test", submit_key: "k".repeat(16), pay_method: "direct", account_id: "acct_1" };
const NEEDS_CODE = ok({ needs_code: true, mobile: "0917 123 4567", verified: false, expires_at: "2027-01-05T12:00:00Z" });
const refused = (status: number, code: string, fields: Record<string, string> = {}): Reply => ({ status, body: { error: { code, message: "No.", fields } } });
const CHANGED_409 = () => refused(409, "offer_changed");

/** Every way the checkout is drawn again after a post: what was posted and what Django answers. */
const REDRAWS: [name: string, post: Record<string, string>, replies: (now: Pack) => Record<string, Reply[]>][] = [
  ["contact to code", CONTACT, () => ({ "checkout/contact": [ok({ token: "T".repeat(43), expires_at: "x" })], "checkout/state": [NEEDS_CODE], "checkout/code/send": [ok({ status: "sent" })] })],
  ["wrong code", { action: "verify", code: "000000" }, () => ({ "checkout/code/verify": [refused(422, "invalid_code", { code: "Wrong code." })], "checkout/state": [NEEDS_CODE] })],
  ["send a new code", { action: "resend" }, () => ({ "checkout/code/send": [ok({ status: "sent" })], "checkout/state": [NEEDS_CODE] })],
  ["change number", { action: "change_number" }, () => ({ "checkout/state": [NEEDS_CODE] })],
  ["missing agreement tick", { ...CONTACT, agree: "" }, () => ({})],
  ["refused contact", CONTACT, () => ({ "checkout/contact": [refused(422, "invalid", { email: "Check it." })] })],
  ["refused bank proof", PLACE, () => ({ "checkout/place": [refused(422, "invalid_proof", { proof: "Not a receipt." })] })],
  ["failed place", PLACE, () => ({ "checkout/place": [{ status: 500, body: {} }] })],
  ["successful verify", { action: "verify", code: "123456" }, () => ({ "checkout/code/verify": [ok({ status: "verified" })], "checkout/state": [STATE] })],
  ["409 offer_changed", PLACE, (now) => ({ "checkout/place": [CHANGED_409()], pack: [ok(now)] })],
];

for (const [name, post, replies] of REDRAWS) {
  for (const [shown, current] of [["canister_shaker", "boxes"], ["boxes", "canister_shaker"]] as const) {
    test(`${name}, shown ${shown} and now ${current}: the page says so, then carries the new pack, and does not say it again`, async () => {
      /* On a 409 this server's first read may still be the old pack; the read it makes again is the new one. */
      const before = name === "409 offer_changed" ? PACKS[shown] : PACKS[current];
      const f = fake(replies(PACKS[current]));
      const page = await (await checkoutPost(flowOf(f, before), { ...post, contents: shown, funnel: "upgrade_sale" }, null))!.text();
      assert.ok(phone(page).includes(NOTICE[current]), "the notice");
      assert.ok(phone(page).includes(YOURS[current]), "the pack in words outside the desktop summary");
      assert.ok(!phone(page).includes(YOURS[shown]));
      assert.equal(/sante-canister-shaker/.test(page), current === "canister_shaker", "the order summary's picture");
      const hidden = hiddenContents(page);
      assert.ok(hidden.length > 0 && hidden.every((v) => v === current), `hidden: ${hidden}`);
      assert.ok(page.includes('name="funnel" value="upgrade_sale"'));
      /* Placing from that page sends the pack it showed, and the same redraw says nothing about a change. */
      const g = fake({ "checkout/place": [PLACED] });
      await checkoutPost(flowOf(g, PACKS[current]), { ...PLACE, contents: hidden[0]!, funnel: "upgrade_sale" }, null);
      assert.equal(g.calls[0]!.body.get("contents"), current);
      const h = fake(replies(PACKS[current]));
      if (name !== "409 offer_changed") {
        const again = await (await checkoutPost(flowOf(h, PACKS[current]), { ...post, contents: hidden[0]!, funnel: "upgrade_sale" }, null))!.text();
        assert.ok(!again.includes("Our package offer changed"));
      }
    });
  }
}

test("a proof too large to send also says the pack changed", async () => {
  const page = await (await checkoutPost(flowOf(fake({}), BOXES), { ...PLACE, contents: "canister_shaker" }, new File([new Uint8Array(5 * 1024 * 1024)], "r.png")))!.text();
  assert.ok(phone(page).includes(NOTICE.boxes) && phone(page).includes(YOURS.boxes));
});

test("opening the checkout is not a change; after December a phone names the pack on every step, the canister or the boxes", async () => {
  for (const state of [[], [STATE], [NEEDS_CODE]]) {
    const token = state.length ? "T".repeat(43) : "";
    const can = await (await checkoutGet({ ...flowOf(fake({ "checkout/state": [...state] }), CANISTER), token })).text();
    assert.ok(phone(can).includes(YOURS.canister_shaker) && !can.includes("Our package offer changed"));
    assert.ok(can.includes('class="text-sm font-semibold text-ink-700 desk:hidden" data-your-package'));
    const boxes = await (await checkoutGet({ ...flowOf(fake({ "checkout/state": [...state] }), BOXES), token })).text();
    assert.ok(phone(boxes).includes(YOURS.boxes));
    assert.doesNotMatch(boxes, /data-offer-changed|Our package offer changed/);
    /* In December, and from an older API, a 2-box page adds nothing. */
    for (const pack of [DECEMBER, OLD]) {
      const page = await (await checkoutGet({ ...flowOf(fake({ "checkout/state": [...state] }), pack), token })).text();
      assert.doesNotMatch(page, /Your package:|data-your-package|data-offer-changed/);
    }
  }
});

/* ---- a December sale address opened while the canister is on offer ---- */

const GONE = "That package is no longer on offer. Please review the package below.";

test("sale_a and sale_b addresses with the canister on offer: no December line, and the funnel is upgrade_sale", async () => {
  for (const code of ["sale_a", "sale_b"]) {
    for (const query of [`?package=${code}`, `?package=${code}&funnel=pack_page`]) {
      const page = await (await checkoutGet({ ...flowOf(fake({}), CANISTER, query), token: "" })).text();
      assert.ok(page.includes(GONE) && !page.includes("December 31"), query);
      assert.ok(page.includes('name="funnel" value="upgrade_sale"'), query);
      assert.ok(phone(page).includes(YOURS.canister_shaker), query);
    }
    const posted = await (await checkoutPost(flowOf(fake({}), CANISTER), { ...CONTACT, package: code }, null))!.text();
    assert.ok(posted.includes(GONE) && posted.includes('name="funnel" value="upgrade_sale"') && !posted.includes('name="package"'));
    const boxes = await (await checkoutGet({ ...flowOf(fake({}), BOXES, `?package=${code}`), token: "" })).text();
    assert.ok(boxes.includes("The Upgrade Sale ended on December 31. The Membership Pack is ₱1,488.00.") && !boxes.includes(GONE));
    assert.ok(boxes.includes('name="funnel" value="pack_page"'));
  }
});

/* ---- "Try again" on the pay-return page keeps the funnel the order came from: the payment-status answer says it ---- */

test("Try again opens the checkout of the funnel the payment status names; a sale package keeps its own address", async () => {
  const checkout = "/funnel/membership-pack/checkout/";
  for (const [pkg, funnel, want] of [
    ["regular", "upgrade_sale", `${checkout}?funnel=upgrade_sale`], ["regular", "pack_page", checkout], ["regular", "", checkout],
    ["regular", "nonsense", checkout], ["regular", undefined, checkout], ["", "upgrade_sale", `${checkout}?funnel=upgrade_sale`],
    ["sale_a", "upgrade_sale", `${checkout}?package=sale_a`], ["sale_b", "", `${checkout}?package=sale_b`],
  ] as const) {
    for (const via of ["token", "ref"]) {
      const f = fake({ "checkout/payment-status": [ok({ payment_status: "expired", via, package: pkg, ...(funnel === undefined ? {} : { funnel }), retry_ok: true, order_number: "SMP-1", pay_url: null })] });
      const ref = via === "ref" ? `?o=${encodeURIComponent(REF)}` : "";
      const flow = { ...flowOf(f, CANISTER), token: via === "ref" ? "" : "T".repeat(43), request: new Request(`${URL0}return/${ref}`) };
      const response = await returnPost(flow, { action: "again" });
      assert.equal(response!.headers.get("location"), want, `${via} ${pkg} ${funnel}`);
    }
  }
});
