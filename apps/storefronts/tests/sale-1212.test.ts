/* The 12.12 Mega Sale (ClickUp z8uq9mr0fk): cart math, countdown, the proxy and its allow-list, the Home block, and the page script's pure helpers. The backend is mocked to API-CONTRACT.md. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { randomBytes } from "node:crypto";
import { cartTotals, countdownParts, countdownTarget, parseState, planOf, saleApi, saleCall, type SaleState } from "../src/lib/sale-1212.ts";
import { ENDED_TEXT, HERO_DESKTOP, HERO_PHONE, INELIGIBLE_TEXT, composition, hero, peso, saleSection, startDay } from "../src/views/sante/sale-1212.ts";
import { saleOrderPage, saleOrdersPage, saleReturnPage } from "../src/lib/sale-orders-flow.ts";
import { homePage } from "../src/lib/dashboard-flow.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { parseOrder } from "../src/lib/shop-types.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);

const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "https://abc.public.blob.vercel-storage.com/can.webp" };
const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "https://abc.public.blob.vercel-storage.com/box.webp" };
const A = { id: "SALE1212-A", label: "Bundle A", name: "Canister Duo Pack", description: "2 Canisters (200g each)", components: [{ ...CAN, qty: 2 }], retail_centavos: 560000, price_centavos: 168000, savings_centavos: 392000, sold_out: false };
const B = { id: "SALE1212-B", label: "Bundle B", name: "SB 10's Value Pack", description: "8 Boxes of SB 10's", components: [{ ...BOX, qty: 8 }], retail_centavos: 592000, price_centavos: 177600, savings_centavos: 414400, sold_out: false };
const C = { id: "SALE1212-C", label: "Bundle C", name: "Canister + SB 10's Pack", description: "1 Canister + 4 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 4 }], retail_centavos: 576000, price_centavos: 172800, savings_centavos: 403200, sold_out: false };
const BODY = (over: Record<string, unknown> = {}) => ({
  state: "during", starts_at: "2026-12-10T00:00:00+08:00", ends_at: "2026-12-16T00:00:00+08:00", server_now: "2026-12-12T10:00:00+08:00", eligible: true, reason: null, bundles: [A, B, C], payment_methods: ["xendit"], ...over,
});
const state = (over: Record<string, unknown> = {}): SaleState => parseState(BODY(over)) as SaleState;

test("one of each bundle: total 518400, retail 1728000, discount 1209600, 3 canisters and 12 boxes", () => {
  const t = cartTotals(state().bundles, [{ id: A.id, qty: 1 }, { id: B.id, qty: 1 }, { id: C.id, qty: 1 }]);
  assert.equal(t.total, 518400);
  assert.equal(t.subtotal, 518400);
  assert.equal(t.retail, 1728000);
  assert.equal(t.discount, 1209600);
  assert.equal(t.shipping, 0);
  assert.deepEqual(t.required, { SPHN01005: 3, SPHN01001: 12 });
  assert.equal(peso(t.retail), "₱17,280");
  assert.equal(peso(t.total), "₱5,184");
  assert.equal(peso(t.discount), "₱12,096");
});

test("cart math: each bundle alone, quantities, the aggregate example (3 A, 2 B, 4 C) and unknown lines", () => {
  const b = state().bundles;
  assert.equal(cartTotals(b, [{ id: A.id, qty: 1 }]).total, 168000);
  assert.deepEqual(cartTotals(b, [{ id: B.id, qty: 1 }]).required, { SPHN01001: 8 });
  assert.deepEqual(cartTotals(b, [{ id: C.id, qty: 1 }]).required, { SPHN01005: 1, SPHN01001: 4 });
  const big = cartTotals(b, [{ id: A.id, qty: 3 }, { id: B.id, qty: 2 }, { id: C.id, qty: 4 }]);
  assert.deepEqual(big.required, { SPHN01005: 10, SPHN01001: 32 });
  assert.equal(big.count, 9);
  assert.equal(cartTotals(b, [{ id: "NOPE", qty: 2 }, { id: A.id, qty: 0 }]).total, 0);
});

test("countdown: parts from the server clock, never below zero; the target follows the phase", () => {
  const p = countdownParts("2026-12-16T00:00:00+08:00", Date.parse("2026-12-12T10:00:00+08:00"));
  assert.deepEqual([p.d, p.h, p.m, p.s], [3, 14, 0, 0]);
  assert.equal(countdownParts("2026-12-16T00:00:00+08:00", Date.parse("2026-12-17T00:00:00+08:00")).left, 0);
  assert.equal(countdownTarget(state({ state: "before" })), "2026-12-10T00:00:00+08:00");
  assert.equal(countdownTarget(state()), "2026-12-16T00:00:00+08:00");
  assert.equal(countdownTarget(state({ state: "after" })), "");
});

test("parseState keeps the contract's shape and drops an unsafe photo address", () => {
  assert.equal(parseState({ state: "nope" }), null);
  assert.equal(parseState({ ...BODY(), bundles: [{ id: "bad id!", components: [] }] }), null);
  const s = parseState(BODY({ bundles: [{ ...A, components: [{ ...CAN, qty: 2, image_url: "javascript:alert(1)" }] }] })) as SaleState;
  assert.equal(s.bundles[0].components[0].image_url, "");
  assert.equal(state({ reason: "affiliate", eligible: false }).reason, "affiliate");
});

test("the campaign block fills the Home body container: no fixed 1040px cap, banner scales at its ratio", () => {
  const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/css/sale-1212.css"), "utf8");
  const root = css.match(/\n\.s12 \{[^}]*\}/)?.[0] ?? "";
  assert.match(root, /width: 100%/); assert.doesNotMatch(root, /margin: 0 auto/);
  assert.doesNotMatch(css, /max-width: *1040px/);
});

test("the hero frame takes its aspect from the image's own size, contains it, and the phone <source> appears only with a phone file", () => {
  const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/css/sale-1212.css"), "utf8");
  assert.match(css, /\.s12-hero \{[^}]*aspect-ratio: var\(--s12-ar-m/);
  assert.match(css, /\.s12-hero \{ aspect-ratio: var\(--s12-ar,/);
  assert.doesNotMatch(css, /aspect-ratio: *2620/); assert.doesNotMatch(css, /2000 *\/ *667/);
  assert.match(css, /\.s12-hero-img \{[^}]*object-fit: contain/);
  assert.match(css, /\.s12-count \{[^}]*margin: -2% 12px 0;/);
  assert.match(css, /\.s12-count \{[^}]*margin: -2% 3\.5% 0;/);
  assert.doesNotMatch(css, /--s12-ph:/);
  assert.deepEqual(HERO_DESKTOP, { file: "img/12-12-mega-sale-hero-2000x667.webp", width: 2000, height: 667 });
  assert.equal(HERO_PHONE, null);
  const cur = hero().value;
  assert.match(cur, /<picture class="s12-hero-pic"><img class="s12-hero-img"/);
  assert.doesNotMatch(cur, /<source/);
  assert.match(cur, /style="--s12-ar: 2000 \/ 667; --s12-ar-m: 2000 \/ 667;"/);
  assert.match(cur, /src="\/assets\/sante\/img\/12-12-mega-sale-hero-2000x667\.webp\?v=[0-9a-f]{8}"/);
  const framed = hero({ file: HERO_DESKTOP.file, width: 1040, height: 600, frame: { width: 2620, height: 720 } }, null).value;
  assert.match(framed, /--s12-ar: 2620 \/ 720; --s12-ar-m: 1040 \/ 600;/);
  const own = hero({ file: HERO_DESKTOP.file, width: 2620, height: 960 }, { file: HERO_DESKTOP.file, width: 1080, height: 720 }).value;
  assert.match(own, /--s12-ar: 2620 \/ 960; --s12-ar-m: 1080 \/ 720;/);
  assert.match(own, /<source media="\(max-width: 767px\)" srcset="\/assets\/sante\/img\/12-12-mega-sale-hero-2000x667\.webp\?v=[0-9a-f]{8}" width="1080" height="720"><img/);
  assert.match(own, /width="2620" height="960" fetchpriority="high"/);
});

test("the Home block: during, with the three bundles, countdown blocks, View details closed, the exact copy", () => {
  const out = saleSection(state(), new Date("2026-12-12T02:00:00Z"), "idem").value;
  assert.match(out, /<img class="s12-hero-img" src="\/assets\/sante\/img\/12-12-mega-sale-hero-2000x667\.webp\?v=[0-9a-f]{8}" alt="Santé 12\.12 Mega Sale, 70% OFF on select bundles\." width="2000" height="667" fetchpriority="high"/);
  assert.match(out, /<h2 id="s12-h" class="s12-sr">/);
  assert.doesNotMatch(out, /s12-1212|s12-ribbon|s12-off|s12-hcan|s12-hbox|s12-pedestal|s12-leaf|s12-hero-bg|Our 12\.12 Mega Sale!|Biggest Sale/);
  assert.match(out, /Shop Our 12\.12 Exclusive Bundles/); assert.match(out, />My Purchases</);
  assert.equal((out.match(/<li><svg class="s12-ico s12-ico-trust"/g) ?? []).length, 4);
  for (const t of ["70% OFF Exclusive Bundles", "Free Shipping Nationwide", "Secure Checkout", "Exclusive for Members &amp; Distributors"]) assert.ok(out.includes(`<span>${t}</span>`), t);
  assert.doesNotMatch(out, /40% Member Discount/);
  assert.match(out, /Stock Up\. Save More\. Live Healthier!/); assert.match(out, /Prepaid Only · Free Shipping Nationwide/);
  assert.equal((out.match(/class="s12-badge"/g) ?? []).length, 3); assert.equal((out.match(/<b>70%<\/b><i>OFF<\/i>/g) ?? []).length, 3);
  for (const t of ["Canister Duo Pack", "SB 10&#x27;s Value Pack", "Canister + SB 10&#x27;s Pack", "₱5,600", "₱1,680", "SAVE ₱3,920", "₱5,920", "₱1,776", "SAVE ₱4,144", "₱5,760", "₱1,728", "SAVE ₱4,032", "2 Canisters (200g each)", "8 Boxes of SB 10&#x27;s", "1 Canister + 4 Boxes of SB 10&#x27;s"]) assert.ok(out.includes(t), t);
  assert.match(out, /id="s12-view" aria-expanded="false" aria-controls="s12-details">/);
  assert.match(out, /<span class="s12-cta-t s12-cta-open">SHOP NOW – 70% OFF<\/span><span class="s12-cta-t s12-cta-close">Hide Promo Bundles<\/span>/);
  assert.match(out, /<p class="s12-cta-note">3 Exclusive Bundles · Free Shipping Nationwide<\/p>/);
  assert.doesNotMatch(out, /View details|VIEW 70% OFF DEALS/);
  assert.match(out, /id="s12-details" hidden/);
  assert.match(out, /SALE ENDS IN/);
  assert.match(out, /data-s12-d>03<\/b>/);
  for (const b of [A, B, C]) assert.match(out, new RegExp(`data-s12-add="${b.id}">(<svg|Add)`));
  assert.match(out, /₱1,680/); assert.match(out, /SAVE ₱3,920/); assert.match(out, /₱5,920/); assert.match(out, /SAVE ₱4,032/);
  assert.match(out, /Secure Checkout · Prepaid Only · Free Shipping Nationwide/);
  assert.match(out, /PROCEED TO CHECKOUT/);
  assert.ok(!out.includes(INELIGIBLE_TEXT));
  assert.doesNotMatch(out, /<script>/); // no inline script
  assert.match(out, /id="s12-data"/);
});

test("scroll targets clear the sticky site header (desktop and phone)", () => {
  const css = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/css/sale-1212.css"), "utf8");
  assert.match(css, /\.s12-details, \.s12-bundles \{ scroll-margin-top: 100px; \}/);
  assert.match(css, /max-width: 767px\) \{ \.s12-details, \.s12-bundles \{ scroll-margin-top: 112px; \}/);
  assert.match(readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8"), /getBoundingClientRect\(\)\.top[^;]*stickyOffset\(\)/);
});

test("Add to Cart opens the cart slider (TWCinc flow) and there is no toast anywhere", () => {
  const dir = path.join(import.meta.dirname, "../public/assets/sante");
  const js = readFileSync(path.join(dir, "js/sale-1212.js"), "utf8");
  const css = readFileSync(path.join(dir, "css/sale-1212.css"), "utf8");
  const out = saleSection(state(), new Date("2026-12-12T02:00:00Z"), "i").value;
  const handler = js.slice(js.indexOf('qa("[data-s12-add]")'), js.indexOf("the drawer: focus stays inside"));
  assert.match(handler, /setQty\(id, qtyOf\(id\) \+ n\);[^]*?\s*track\("AddToCart"[^\n]*\n\s*openDrawer\(\);/);
  assert.doesNotMatch(handler, /Toast/);
  assert.doesNotMatch(out, /s12-toast/);
  assert.doesNotMatch(js, /toast|Toast/);
  assert.doesNotMatch(css, /toast/);
});

test("the Home block: before the sale the buttons are disabled 'Available December 10' and the label says SALE STARTS IN", () => {
  const out = saleSection(state({ state: "before", server_now: "2026-12-09T10:00:00+08:00" }), new Date("2026-12-09T02:00:00Z"), "i").value;
  assert.match(out, /SALE STARTS IN/);
  assert.match(out, /aria-controls="s12-details"><svg[^>]*s12-cta-cart[\s\S]*?s12-cta-open">VIEW 70% OFF DEALS<\/span>/);
  assert.doesNotMatch(out, /SHOP NOW|View details|SALE ENDS IN/);
  assert.match(out, /<button type="button" class="s12-viewbtn" disabled aria-disabled="true" id="s12-view"/);
  assert.match(out, /<p class="s12-cta-note">Opens Dec 10, 12:00 AM<\/p>/);
  assert.doesNotMatch(out, /3 Exclusive Bundles/);
  assert.match(out, /id="s12-details" hidden>/);
  const during = saleSection(state({ state: "during" }), new Date("2026-12-12T02:00:00Z"), "i").value;
  assert.doesNotMatch(during.match(/<button[^>]*id="s12-view"[^>]*>/)![0], /disabled/);
  assert.match(during, /3 Exclusive Bundles · Free Shipping Nationwide/);
  assert.doesNotMatch(during, /Opens Dec 10/);
  const js = readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8");
  assert.match(js, /viewBtn\.addEventListener\("click", function \(\) \{\s*if \(viewBtn\.disabled \|\| phase !== "during"\) return;/);
  assert.equal((out.match(/disabled data-s12-add="[^"]+">Available December 10/g) ?? []).length, 3);
  assert.equal(startDay("2026-12-10T00:00:00+08:00"), "December 10");
});

test("the Home block: after the sale is one compact ended strip, no prices", () => {
  const out = saleSection(state({ state: "after" }), new Date(), "i").value;
  assert.match(out, new RegExp(ENDED_TEXT));
  assert.equal(ENDED_TEXT, "PROMOTION HAS ENDED");
  assert.doesNotMatch(out, /s12-view|s12-cta|data-s12-d|SALE ENDS IN|SALE STARTS IN/);
  assert.doesNotMatch(out, /₱1,680|s12-hero|data-s12-add/);
  assert.match(out, /class="s12 s12-over"/); assert.match(out, /role="status"/);
});

test("the Home block: ineligible shows the message and disabled buttons, sold out shows Sold Out", () => {
  const no = saleSection(state({ eligible: false, reason: "no_benefits" }), new Date(), "i").value;
  assert.match(no, /This promotion is exclusive to eligible Santé members and distributors\./);
  assert.match(no, /disabled data-s12-add="SALE1212-A">Members and distributors only/);
  assert.doesNotMatch(no, /upgrade/i);
  const sold = saleSection(state({ bundles: [{ ...A, sold_out: true }, B, C] }), new Date(), "i").value;
  assert.match(sold, /disabled data-s12-add="SALE1212-A">Sold Out/);
  assert.match(sold, /data-s12-add="SALE1212-B"><svg/);
});

test("bundle cards show Coach Ed's composed packshot as is (3:2, fixed size, contain); a bundle with no packshot falls back to the catalog photos", () => {
  const [a, b, c] = state().bundles.map((x) => composition(x).value);
  assert.match(a, /bundle-a-canister-duo\.webp\?v=[0-9a-f]{8}" alt="2 Canisters \(200g each\)" width="1200" height="800"/);
  assert.match(b, /bundle-b-8x-sb10\.webp.*width="1536" height="1024"/);
  assert.match(c, /bundle-c-canister-plus-4-sb10\.webp.*width="1536" height="1024"/);
  const data = JSON.parse(saleSection(state(), new Date("2026-12-10T02:00:00Z"), "i").value.match(/id="s12-data">([^]*?)<\/script>/)![1]) as { bundles: { id: string; packshot: string }[] };
  assert.match(data.bundles.find((x) => x.id === "SALE1212-A")!.packshot, /bundle-a-canister-duo\.webp\?v=[0-9a-f]{8}$/);
  assert.match(data.bundles.find((x) => x.id === "SALE1212-C")!.packshot, /bundle-c-canister-plus-4-sb10\.webp/);
  const other = composition({ ...C, id: "SALE1212-X" } as never).value;
  assert.equal((other.match(/class="s12-can"/g) ?? []).length, 1); assert.equal((other.match(/class="s12-box"/g) ?? []).length, 4);
  const two = composition({ ...A, id: "SALE1212-Y" } as never).value;
  assert.equal((two.match(/class="s12-can"/g) ?? []).length, 2);
});

/* ---- the proxy ---- */
type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> | FormData; auth: string }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    const headers = init.headers as Record<string, string>;
    calls.push({ path: route, body: init.body instanceof FormData ? init.body : JSON.parse(String(init.body)), auth: headers.Authorization });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, request: Request, token = TOKEN): Dash {
  return { site: SITE, call: { request, host: "demo.negosyotest.com", visitor_ip: "203.0.113.9", member_token: token, binding: "", env: fullEnv }, calls: { env, fetchImpl: f.fetchImpl, log: () => {} } };
}
const post = (p: string, body: unknown, type = "application/json") => new Request(`http://www.santetest.com/dashboard/sale-1212/api/${p}`, { method: "POST", headers: { "content-type": type }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("planOf: only state, quote, orders/place and orders/<id>/pay, all POST", () => {
  assert.equal(planOf("GET", ["state"]), null);
  assert.equal(planOf("POST", ["products"]), null);
  assert.equal(planOf("POST", ["orders", "place", "pay"]), null);
  assert.equal(planOf("POST", ["orders", "../x", "pay"]), null);
  assert.deepEqual(planOf("POST", ["quote"], { lines: [{ id: "A", qty: 1 }], evil: 1 }), { path: "quote", payload: { lines: [{ id: "A", qty: 1 }] }, multipart: false });
  assert.equal(planOf("POST", ["orders", "place"])?.multipart, true);
  assert.equal(planOf("POST", ["orders", "ord_1", "pay"])?.path, "orders/ord_1/pay");
});

test("proxy: quote passes the session token, the host and the visitor address to Django, and never the secret to the browser", async () => {
  const quote = { lines: [], retail_total_centavos: 1728000, discount_centavos: 1209600, subtotal_centavos: 518400, shipping_centavos: 0, total_centavos: 518400, components_required: { SPHN01005: 3, SPHN01001: 12 }, fingerprint: "fp" };
  const f = fake({ "sale-1212/quote": [{ status: 200, body: quote }] });
  const r = await saleApi(dashOf(f, post("quote", { lines: [{ id: A.id, qty: 1 }] })), ["quote"]);
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.equal(JSON.parse(text).total_centavos, 518400);
  assert.ok(!text.includes(secret));
  const c = f.calls[0];
  assert.equal(c.auth, `Bearer ${secret}`);
  assert.deepEqual(c.body, { lines: [{ id: A.id, qty: 1 }], host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "203.0.113.9" });
});

test("proxy: place is multipart, the browser's own host, token and visitor_ip are replaced by the server's", async () => {
  const f = fake({ "sale-1212/orders/place": [{ status: 200, body: { order_id: "o1", order_number: "S12-1", replay: false, invoice_url: "https://checkout.xendit.co/x" } }] });
  const fd = new FormData();
  for (const [k, v] of Object.entries({ lines: "[]", fingerprint: "fp", submit_key: "k", host: "evil.test", token: "stolen", visitor_ip: "1.1.1.1" })) fd.append(k, v);
  const req = new Request("http://www.santetest.com/dashboard/sale-1212/api/orders/place", { method: "POST", body: fd });
  const r = await saleApi(dashOf(f, req), ["orders", "place"]);
  assert.equal(r.status, 200);
  const sent = f.calls[0].body as FormData;
  assert.deepEqual(sent.getAll("host"), ["demo.negosyotest.com"]);
  assert.deepEqual(sent.getAll("token"), [TOKEN]);
  assert.deepEqual(sent.getAll("visitor_ip"), ["203.0.113.9"]);
  assert.equal(sent.get("fingerprint"), "fp");
});

test("proxy: a refusal is passed on whole (sold_out 409), signed out may only read state, an unknown path is 404, a dead API is 503", async () => {
  const f = fake({ "sale-1212/quote": [{ status: 409, body: { error: { code: "sold_out", message: "Sold out." } } }], "sale-1212/state": [{ status: 200, body: BODY({ eligible: false, reason: "signed_out" }) }] });
  const r = await saleApi(dashOf(f, post("quote", { lines: [] })), ["quote"]);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error.code, "sold_out");
  assert.equal((await saleApi(dashOf(f, post("quote", { lines: [] }), ""), ["quote"])).status, 401);
  assert.equal((await saleApi(dashOf(f, post("state", {}), ""), ["state"])).status, 200);
  assert.equal((await saleApi(dashOf(f, post("nope", {})), ["nope"])).status, 404);
  const dead = fake({});
  assert.equal((await saleApi(dashOf(dead, post("quote", { lines: [] })), ["quote"])).status, 503);
  assert.equal((await saleCall({ host: "h", token: "t", plan: { path: "state", payload: {}, multipart: false } }, { env: { apiBase: "http://api.test", secret: "short" }, log: () => {} })).state, "failed");
});

/* ---- the Home ---- */
const ME = { status: 200, body: { member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } } };
const homeReplies = (sale: Reply[]) => ({ "member/me": [ME], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }], "sale-1212/state": sale });
const homeDash = (f: ReturnType<typeof fake>): Dash => dashOf(f, new Request("http://www.santetest.com/dashboard/"));

test("Home: the sale block sits first, with its sheet and script; the member's Home follows it", async () => {
  const f = fake(homeReplies([{ status: 200, body: BODY() }]));
  const page = await (await homePage(homeDash(f))).text();
  assert.ok(page.indexOf('id="s12"') > 0 && page.indexOf('id="s12"') < page.indexOf("mh-welcome"));
  assert.match(page, /css\/sale-1212\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/sale-1212\.js\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/pack-address\.js/);
});

test("Home: a site the sale is off for (404), a dead API or a bad answer shows the Home with no sale block; after the sale only the ended strip", async () => {
  for (const reply of [{ status: 404, body: {} }, { status: 200, body: { state: "weird" } }]) {
    const page = await (await homePage(homeDash(fake(homeReplies([reply]))))).text();
    assert.doesNotMatch(page, /id="s12"/); assert.match(page, /mh-welcome/);
  }
  const noCall = homeReplies([]);
  const page = await (await homePage(homeDash(fake(noCall)))).text();
  assert.doesNotMatch(page, /id="s12"/);
  const ended = await (await homePage(homeDash(fake(homeReplies([{ status: 200, body: BODY({ state: "after" }) }]))))).text();
  assert.match(ended, /PROMOTION HAS ENDED/);
  assert.doesNotMatch(ended, /js\/sale-1212\.js/);
  assert.match(ended, /css\/sale-1212\.css\?v=[0-9a-f]{8}/); assert.match(ended, /class="s12 s12-over"/);
});

/* ---- the page script's pure helpers (the same sums the server's quote gives) ---- */
function scriptHelpers() {
  const window: Record<string, unknown> = {};
  vm.runInNewContext(readFileSync(path.join(import.meta.dirname, "../public/assets/sante/js/sale-1212.js"), "utf8"), { window });
  return window.NOSale1212 as {
    peso(c: number): string; cartTotals(b: unknown, l: unknown): { total: number; retail: number; discount: number; required: Record<string, number> };
    countdownParts(t: string, n: number): { d: number; h: number; m: number; s: number; left: number }; readCart(raw: string, b: unknown, max: number): { id: string; qty: number }[]; mobileOf(t: string): string;
  };
}

test("page script: cart math, countdown, cart restore and the +63 box agree with the server-side helpers", () => {
  const h = scriptHelpers();
  const lines = [{ id: A.id, qty: 1 }, { id: B.id, qty: 1 }, { id: C.id, qty: 1 }];
  const t = h.cartTotals([A, B, C], lines);
  assert.deepEqual([t.total, t.retail, t.discount], [518400, 1728000, 1209600]);
  assert.deepEqual({ ...t.required }, { SPHN01005: 3, SPHN01001: 12 });
  assert.equal(h.peso(1680 * 100), "₱1,680"); assert.equal(h.peso(1209600), "₱12,096");
  const p = h.countdownParts("2026-12-16T00:00:00+08:00", Date.parse("2026-12-12T10:00:00+08:00"));
  assert.deepEqual([p.d, p.h, p.m, p.s], [3, 14, 0, 0]);
  assert.equal(JSON.stringify(h.readCart(JSON.stringify({ [A.id]: 2, [B.id]: 500, "SALE-X": 3, [C.id]: "abc" }), [A, B, C], 99)), JSON.stringify([{ id: A.id, qty: 2 }, { id: B.id, qty: 99 }]));
  assert.equal(h.readCart("not json", [A], 99).length, 0);
  assert.equal(h.mobileOf("0917 123 4567"), "+639171234567");
  assert.equal(h.mobileOf("123"), "");
});

/* ---- Your 12.12 orders and the Xendit return ---- */
const ROW = { id: "ord_1", order_number: "S12-0001", status: "placed", payment_status: "pending", payment_state: "awaiting_payment", subtotal_centavos: 518400, shipping_charged_centavos: 0, total_centavos: 518400, created_at: "2026-12-12T02:00:00Z" };
const DETAIL = { ...ROW, receiver_name: "Juan", receiver_mobile: "+639171234567", delivery_address: "1 Main St", courier: "", tracking_no: "", shipped_on: "", delivered_on: "", cancel_note: "", invoice_url: "https://checkout.xendit.co/web/abc", returned: false, can_pay_again: false,
  lines: [{ code: "SALE1212-A", name: "Canister Duo Pack", quantity: 1, srp_centavos: 560000, line_srp_total_centavos: 560000, line_charged_centavos: 168000 }] };

test("Your 12.12 orders: the list and each old order page redirect to My Purchases (the order's card), behind the member gate", async () => {
  const list = await saleOrdersPage(dashOf(fake({ "member/me": [ME] }), new Request("http://www.santetest.com/dashboard/sale-1212/orders/")));
  assert.equal(list.status, 303); assert.equal(list.headers.get("location"), "/dashboard/purchases/"); // the separate list is gone (SALE-1212-ORDERS-PAGE-REMOVE)
  const dead = await saleOrdersPage(dashOf(fake({ "member/me": [{ status: 401, body: {} }] }), new Request("http://www.santetest.com/")));
  assert.notEqual(dead.headers.get("location"), "/dashboard/purchases/"); // signed out: the usual member gate
  const one = await saleOrderPage(dashOf(fake({ "member/me": [ME] }), new Request("http://www.santetest.com/")), "ord_1");
  assert.equal(one.status, 308); assert.equal(one.headers.get("location"), "/dashboard/purchases/#order-ord_1"); // MYPURCHASES-ORDER-CARDS: no separate order page
  const bad = await saleOrderPage(dashOf(fake({ "member/me": [ME] }), new Request("http://www.santetest.com/")), "../x");
  assert.equal(bad.status, 404);
  const gone = await saleOrderPage(dashOf(fake({ "member/me": [{ status: 401, body: {} }] }), new Request("http://www.santetest.com/")), "ord_1");
  assert.notEqual(gone.headers.get("location"), "/dashboard/purchases/#order-ord_1"); // signed out: the usual gate first
});

test("My Purchases: a 12.12 order awaiting payment polls and offers Continue to payment; a paid one has the receipt and the five-step tracker; an expired one keeps Place a new order, and Pay again only when the server allows it", () => {
  const timeline = (over: Record<string, unknown>) => { const d = parseOrder({ ...DETAIL, ...over })!; return String(purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", sales: [d], shopDetails: { [d.id]: d } })); };
  const waiting = timeline({});
  assert.match(waiting, /id="order-ord_1"/);
  assert.match(waiting, /data-mp-poll="1" data-mp-status="awaiting_payment" data-mp-status-path="\/dashboard\/sale-1212\/api\/orders\/ord_1"/);
  assert.match(waiting, /href="https:\/\/checkout\.xendit\.co\/web\/abc" rel="noopener">Continue to payment/);
  assert.match(waiting, /Canister Duo Pack/); assert.doesNotMatch(waiting, /View receipt/); assert.match(waiting, /mp-steps/);
  const paid = timeline({ payment_state: "verified", status: "confirmed", invoice_url: "" });
  assert.match(paid, /data-mp-receipt="[^"]+">View receipt<\/button>/); assert.doesNotMatch(paid, /View order|data-mp-poll/);
  assert.match(paid, /is-done"[^>]*><span class="mp-step-dot">&#10003;<\/span><span class="mp-step-lbl">Payment Verified/);
  assert.match(paid, /is-current" aria-current="step"><span class="mp-step-dot">3<\/span><span class="mp-step-lbl">For Booking/);
  const expired = timeline({ payment_state: "expired", invoice_url: "", can_pay_again: false });
  assert.match(expired, /Place a new order/); assert.doesNotMatch(expired, /Pay again/);
  assert.match(timeline({ payment_state: "expired", invoice_url: "", can_pay_again: true }), /data-mp-pay="\/dashboard\/sale-1212\/api\/orders\/ord_1\/pay">Pay again<\/button>/);
});

test("the Xendit return goes to My Purchases at the order's card; the proxy allow-list has the order reads", () => {
  const to = (u: string) => saleReturnPage(dashOf(fake({}), new Request(u))).headers.get("location");
  assert.equal(to("http://www.santetest.com/dashboard/sale-1212/return/?order=ord_1"), "/dashboard/purchases/#order-ord_1");
  assert.equal(to("http://www.santetest.com/dashboard/sale-1212/return/?order=../x"), "/dashboard/purchases/");
  assert.equal(planOf("POST", ["orders"])?.path, "orders");
  assert.equal(planOf("POST", ["orders", "ord_1"])?.path, "orders/ord_1");
});

test("V5 fixes: no inventory breakdown in the cart, no lock icon on the checkout buttons, no email field in delivery details", () => {
  const dir = path.join(import.meta.dirname, "../public/assets/sante");
  const js = readFileSync(path.join(dir, "js/sale-1212.js"), "utf8");
  const css = readFileSync(path.join(dir, "css/sale-1212.css"), "utf8");
  const out = saleSection(state(), new Date("2026-12-12T02:00:00Z"), "i").value;
  assert.doesNotMatch(out, /Underlying inventory|s12-req/); assert.doesNotMatch(js, /s12-req|nameOfCode/); assert.doesNotMatch(css, /s12-req/);
  assert.match(out, /data-s12-proceed><span>PROCEED TO CHECKOUT<\/span>/); assert.match(out, /data-s12-place><span>PLACE ORDER AND PAY<\/span>/);
  assert.match(out, /Total retail value/); assert.match(out, /12\.12 Discount/); assert.match(out, /Shipping/);
  assert.doesNotMatch(out, /s12-email|Email for order updates|contact_email|data-s12-err="email"/);
  assert.doesNotMatch(js, /s12-email|contact_email/);
});

test("the CTA script: Hide Promo Bundles control, measured sticky offset, requestAnimationFrame, reduced motion, phase label", async () => {
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../public/assets/sante/js/sale-1212.js", import.meta.url), "utf8");
  assert.match(js, /requestAnimationFrame/); assert.match(js, /getComputedStyle/); assert.match(js, /window\.scrollTo/);
  assert.match(js, /prefers-reduced-motion/); assert.match(js, /PROMOTION HAS ENDED/);
  assert.doesNotMatch(js, /View details/);
  assert.match(saleSection(state(), new Date("2026-12-12T02:00:00Z"), "i").value, /Hide Promo Bundles/);
});
