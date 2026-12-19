/* TWC-TAB-ICON (ClickUp z8uq9m92fv, bug "the tab goes back to Santé"): every page of a TWC site carries the TWC tab icon and touch icon, exactly once, on the
   installable host and on any other host of the site; a Santé site keeps the Santé icon. The pages are the real ones: the Home (with the Christmas sale
   block), Purchases, Products, Partnership, Shop, sign-in, and the indexable and noindex funnel pages. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { homePage, purchasesPage, type Dash } from "../src/lib/dashboard-flow.ts";
import { picCatalogPage } from "../src/lib/pic-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { shopPage } from "../src/lib/shop-flow.ts";
import { chrome, signInDocument, signInModel } from "../src/views/sante/member.ts";
import { landingDocument, landingSeo } from "../src/views/sante/pack-landing.ts";
import { packContext, packDocument } from "../src/views/sante/pack-page.ts";
import { html } from "../src/lib/html.ts";
import { upgradeSaleShareHead } from "../src/lib/seo.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);
const TWC_ICON = /<link rel="icon" type="image\/png" sizes="32x32" href="\/assets\/sante\/img\/twc-favicon-32\.png\?v=[0-9a-f]{8}">/g;
const TWC_TOUCH = /<link rel="apple-touch-icon" sizes="180x180" href="\/assets\/sante\/img\/(?:app-icon-180|twc-touch-180)\.png\?v=[0-9a-f]{8}">/g;
const ANY_ICON = /<link rel="icon"/g;
const ANY_TOUCH = /<link rel="apple-touch-icon"/g;

const ME = { member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } };
const XMAS = { campaign: "xmas_gift_2026", title: "Christmas Wellness Gift Sale", state: "during", starts_at: "2026-12-16T00:00:00+08:00", ends_at: "2026-12-26T00:00:00+08:00", server_now: "2026-12-20T10:00:00+08:00", eligible: true, reason: null, payment_methods: ["xendit"],
  bundles: [{ id: "XMAS-A", label: "BUNDLE A", name: "Christmas Gift Pack", description: "4 Boxes", components: [{ code: "SPHN01001", name: "Box", image_url: "https://abc.public.blob.vercel-storage.com/box.webp", qty: 4 }], gifts: [], retail_centavos: 296000, price_centavos: 118400, savings_centavos: 177600, sold_out: false }] };
const BLOB = "https://abc.public.blob.vercel-storage.com/x.webp";
const CATALOG = { categories: [{ slug: "all", name: "All Products", icon: "leaf", count: 1 }], selected: "all", banner: null, total: 1,
  products: [{ slug: "canister", name: "Sample canister", variant_label: "With Stevia", packaging: "200g", short_description: "About", image: { url: BLOB, alt: "x" }, badge: null, category: "barley", is_sample: false }] };
const SHOP_PRODUCT = { id: "p1", code: "C-p1", name: "Barley p1", category: "Barley", short_description: "", image_url: null, variant_label: "30 sachets", packaging: "Box", srp_centavos: 100000, price_centavos: 80000, shipping_ready: true };
const AFFILIATE_ME = { member: { ...ME.member, capabilities: { sms_marketing: false, store_owner: false, affiliate: true } } };
const ANSWERS: Record<string, unknown> = {
  "member/pic/catalog": CATALOG, "member/shop/products": { products: [SHOP_PRODUCT], discount_pct: 20, currency: "PHP" }, "member/shop/recipients": { recipients: [] },
  "member/me": ME, "member/pack": { pack: null, registration: null }, "member/orders": { cards: [] }, "member/notices": { notices: [] }, "sale-xmas/state": XMAS, "sale-xmas/orders": { orders: [] }, "sale-1212/orders": { orders: [] },
};
const fetchFor = (answers: Record<string, unknown>) => (url: string): Promise<Response> => {
  const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "").split("?")[0];
  return Promise.resolve(route in answers ? Response.json(answers[route]) : Response.json({ error: { code: "not_found", message: "x" } }, { status: 404 }));
};
const dashOf = (site: object, path: string, answers: Record<string, unknown> = ANSWERS): Dash => ({
  site, call: { request: new Request(`https://dash.twcako.com${path}`), host: "dash.twcako.com", visitor_ip: "203.0.113.9", member_token: TOKEN, binding: "", env: fullEnv },
  calls: { env, fetchImpl: fetchFor(answers), log: () => {} },
}) as unknown as Dash;

async function pages(site: object): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const take = async (name: string, run: () => Promise<Response>) => {
    const r = await run();
    assert.equal(r.status, 200, `${name} answered ${r.status}`);
    out[name] = await r.text();
  };
  await take("home (Christmas sale block)", () => homePage(dashOf(site, "/dashboard/")));
  await take("purchases", () => purchasesPage(dashOf(site, "/dashboard/purchases/")));
  await take("products", () => picCatalogPage(dashOf(site, "/dashboard/products/")));
  await take("partnership", () => partnershipPage(dashOf(site, "/dashboard/partnership/")));
  await take("shop", () => shopPage(dashOf(site, "/dashboard/shop/", { ...ANSWERS, "member/me": AFFILIATE_ME }))); // the Shop is the affiliate's page
  out["sign-in"] = signInDocument(chrome(site as never), signInModel()).value;
  return out;
}

const TWC = { ...SITE, member_site: true };
const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 1, label: "v1.0", effective_date: "2026-11-01" }, payment_accounts: [] } as never;

test("a TWC site: every dashboard page has the TWC tab icon and touch icon once, on the installable host and on another host of the site", async () => {
  for (const site of [{ ...TWC, pwa: true }, TWC]) {
    const found = await pages(site);
    assert.equal(Object.keys(found).length, 6);
    assert.match(found["home (Christmas sale block)"], /id="s12"/); // the sale-banner render path is the one walked
    for (const [name, page] of Object.entries(found)) {
      assert.equal(page.match(TWC_ICON)?.length, 1, `${name}: TWC icon`);
      assert.equal(page.match(ANY_ICON)?.length, 1, `${name}: one icon tag`);
      assert.equal(page.match(TWC_TOUCH)?.length, 1, `${name}: TWC touch icon`);
      assert.equal(page.match(ANY_TOUCH)?.length, 1, `${name}: one touch icon tag`);
      assert.doesNotMatch(page, /sante-favicon|sante-apple-touch/, name);
    }
  }
});

test("a TWC site: the indexable landing page and the noindex funnel pages carry the TWC icons, never the Santé fallback", () => {
  const ctx = packContext(TWC as never, PACK);
  const landing = landingDocument({ ...ctx, seo: landingSeo(ctx, "twcako.com", PACK) }).value;
  const noindex = landingDocument(ctx).value;
  const shareOnly = packDocument({ ...ctx, seo: upgradeSaleShareHead("twcako.com", "Sale") }, { title: "Sale", content: html`<p>x</p>` }).value;
  for (const [name, page] of Object.entries({ landing, noindex, shareOnly })) {
    assert.equal(page.match(TWC_ICON)?.length, 1, `${name}: TWC icon`);
    assert.equal(page.match(ANY_ICON)?.length, 1, `${name}: one icon tag`);
    assert.equal(page.match(TWC_TOUCH)?.length, 1, `${name}: TWC touch icon`);
    assert.equal(page.match(ANY_TOUCH)?.length, 1, `${name}: one touch icon tag`);
    assert.doesNotMatch(page, /sante-favicon|sante-apple-touch/, name);
  }
});

test("a Santé site keeps the Santé S icon on its landing page and carries no TWC icon anywhere", async () => {
  const found = await pages(SITE);
  for (const [name, page] of Object.entries(found)) assert.doesNotMatch(page, /twc-favicon|twc-touch|app-icon-180/, name);
  const ctx = packContext(SITE as never, PACK);
  const landing = landingDocument({ ...ctx, seo: landingSeo(ctx, "www.santetest.com", PACK) }).value;
  assert.match(landing, /<link rel="icon" type="image\/png" sizes="32x32" href="\/assets\/sante\/img\/sante-favicon-32\.png\?v=[0-9a-f]{8}">/);
  assert.match(landing, /sante-apple-touch-icon-180\.png/);
  assert.doesNotMatch(landing, /twc-favicon|twc-touch/);
  assert.doesNotMatch(landingDocument(ctx).value, /twc-favicon|twc-touch/);
});
