/* The January Stock-Up Sale (parent task z8uq9mywgt): the Year-End block with live percent and gifts and best-before lines. The backend is mocked to the Year-End contract.
   The later offer (other prices, no gift) is written here only: tests are never served. */
import test from "node:test";
import vm from "node:vm";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { randomBytes, webcrypto } from "node:crypto";
import { CAMPAIGNS, CAMPAIGN_JANUARY, CAMPAIGN_YEAR_END, parseState, saleApi, salePercent, type SaleState } from "../src/lib/sale-1212.ts";
import { BUNDLE_PACKSHOTS, VIEW_1212, VIEW_JANUARY, VIEW_XMAS, VIEW_YEAR_END, saleSection, viewOf } from "../src/views/sante/sale-1212.ts";
import { saleOrderPage, saleReturnPage } from "../src/lib/sale-orders-flow.ts";
import { purchasesTimeline } from "../src/views/sante/pack-purchases.ts";
import { homePage, pickSale, purchasesPage } from "../src/lib/dashboard-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import type { ShopOrderRow } from "../src/lib/shop-types.ts";
import { SITE } from "./site.ts";
import { makeDocument } from "./dom.mjs";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret };
const fullEnv = { ...env, hostAliases: "" };
const TOKEN = "M".repeat(43);
const APP = path.join(import.meta.dirname, "..");
const read = (f: string): string => readFileSync(path.join(APP, f), "utf8");

const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "https://abc.public.blob.vercel-storage.com/box.webp" };
const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "https://abc.public.blob.vercel-storage.com/can.webp" };
const SHAKER = { code: "GIFT-SHAKER", name: "Shaker", qty: 1 };
type Bundle = { id: string; label: string; name: string; description: string; components: unknown[]; gifts: unknown[]; retail_centavos: number; price_centavos: number; savings_centavos: number; sold_out: boolean };
const bundle = (id: string, name: string, description: string, components: unknown[], retail: number, price: number, gifts: unknown[]): Bundle =>
  ({ id, label: id, name, description, components, gifts, retail_centavos: retail, price_centavos: price, savings_centavos: retail - price, sold_out: false });
const offer = (prices: [number, number, number], gifts: unknown[]): Bundle[] => [
  bundle("JAN-A", "Barley 10's Stock-Up Pack", "6 Boxes of SB 10's", [{ ...BOX, qty: 6 }], 444000, prices[0], gifts),
  bundle("JAN-B", "Barley Combo Pack", "1 SB Canister + 3 Boxes of SB 10's", [{ ...CAN, qty: 1 }, { ...BOX, qty: 3 }], 502000, prices[1], gifts),
  bundle("JAN-C", "Canister Duo Pack", "2 SB Canisters", [{ ...CAN, qty: 2 }], 560000, prices[2], gifts),
];
const NOW: [number, number, number] = [177600, 200800, 224000];
const LATER: [number, number, number] = [133200, 150600, 168000];
const FIRST = offer(NOW, [SHAKER]);
const CANDATE = "Canister: Best before July 2027";
const BOXDATE = "SB 10's: Best before September 2027";
const NO_SHAKER = "Not enough free shakers are left for this order, so it comes without one. The bundle price is the same.";

const BODY = (over: Record<string, unknown> = {}) => ({
  campaign: "january_2027", title: "January Stock-Up Sale", state: "during", starts_at: "2027-01-01T00:00:00+08:00", ends_at: "2027-02-01T00:00:00+08:00", server_now: "2027-01-05T10:00:00+08:00",
  eligible: true, reason: null, bundles: FIRST, payment_methods: ["xendit"], ...over,
});
const state = (over: Record<string, unknown> = {}): SaleState => parseState(BODY(over)) as SaleState;
const section = (over: Record<string, unknown> = {}, view = VIEW_JANUARY) => saleSection(state(over), new Date(state(over).server_now), "idem", view).value;
const cardOf = (out: string, id: string) => out.match(new RegExp(`data-s12-card="${id}"[^]*?</article>`))![0];
const esc = (s: string) => s.replaceAll("'", "&#x27;");

test("the campaign: its slug, paths, view and pictures; newest first", () => {
  assert.deepEqual(CAMPAIGN_JANUARY, { key: "january", slug: "sale-january", api: "/dashboard/sale-january/api", returnPath: "/dashboard/sale-january/return/", ordersPath: "/dashboard/sale-january/orders/" });
  assert.equal(CAMPAIGNS[0], CAMPAIGN_JANUARY); assert.equal(viewOf(CAMPAIGN_JANUARY), VIEW_JANUARY);
  for (const [id, f] of [["JAN-A", "bundle-a6"], ["JAN-B", "bundle-b3"], ["JAN-C", "bundle-c"]] as const) assert.equal(BUNDLE_PACKSHOTS[id]!.file, `img/sale-year-end/${f}.webp`);
});

test("the Year-End block with the server's prices: percent on the banner, badges, cart label, heading and trust line", () => {
  const out = section();
  assert.match(out, /<section class="s12 s12-yearend s12-january" id="s12"/);
  assert.match(out, /sale-january\/hero-banner-2000x667\.webp\?v=[0-9a-f]{8}" alt="Santé January Stock-Up Sale, 60% OFF\. January 1–13, 2027\."/);
  assert.match(out, /<b data-s12-live="pct">60%<\/b><span>OFF<\/span>/);
  assert.match(out, /<p>January 1–13, 2027 Only<\/p>/); assert.match(out, /data-s12-live="discount">January Discount \(60%\)</); assert.match(out, /data-s12-live="trust">60% OFF Stock-Up Bundles</);
  for (const [id, price, save] of [["JAN-A", "₱1,776", "₱2,664"], ["JAN-B", "₱2,008", "₱3,012"], ["JAN-C", "₱2,240", "₱3,360"]] as const) {
    const card = cardOf(out, id);
    assert.match(card, /<b>60%<\/b><i>OFF<\/i>/); assert.ok(card.includes(`>${price}</strong>`), id); assert.ok(card.includes(`SAVE ${save}`), id); assert.match(card, /<span>Buy Now<\/span>/);
  }
  assert.doesNotMatch(out, /lowest|last chance|biggest|Year-End Mega|December/i);
});

test("another price from the server is another percent, with nothing typed in the page", () => {
  const out = section({ bundles: offer(LATER, []) });
  assert.match(out, /<b data-s12-live="pct">70%<\/b>/); assert.match(out, /January Discount \(70%\)/); assert.match(out, /70% OFF Stock-Up Bundles/); assert.doesNotMatch(out, /60%/);
  assert.equal(salePercent(state().bundles), 60);
  const mixed = section({ bundles: [FIRST[0], offer(LATER, [])[1]] });
  assert.match(mixed, /data-s12-hero-pct hidden/); assert.match(mixed, /data-s12-live="discount">January Discount</);
});

/* A no-gift card shows no gift wording, icon or picture: the one gift paragraph is hidden (the sheet then shows nothing of it), has no words and a hidden picture; the rest of the card has none. */
function noGiftShown(out: string): void {
  assert.doesNotMatch(out, /FREE Shaker|FREE gifts? shaker/i);
  assert.match(read("public/assets/sante/css/sale-1212.css"), /\.s12-january \.s12-gift\[hidden\][^{}]*\{ display: none; \}/);
  for (const id of ["JAN-A", "JAN-B", "JAN-C"]) {
    const card = cardOf(out, id), hidden = new RegExp(`<p class="s12-gift" data-s12-gift="${id}" hidden>[^]*?</p>`);
    const para = card.match(hidden)![0];
    assert.ok(para.includes(`<span data-s12-gift-text="${id}"></span>`), `${id}: no words`); assert.equal(picOf(out, id)![1], " hidden", id);
    assert.doesNotMatch(card.replace(hidden, ""), /gift|shaker|FREE/i, id);
  }
}

test("gifts show when the server sends them and are gone when it does not; the gift words are never typed in the page", () => {
  for (const id of ["JAN-A", "JAN-B", "JAN-C"]) assert.match(cardOf(section(), id), /<p class="s12-gift" data-s12-gift="JAN-.">[^]*FREE Shaker/);
  const none = section({ bundles: offer(NOW, []) });
  noGiftShown(none);
  assert.equal((none.match(/<p class="s12-gift" data-s12-gift="JAN-." hidden>/g) ?? []).length, 3);
  /* the script's one typed sentence is Coach Ed's shaker rule; every gift name still comes from the server */
  for (const f of ["public/assets/sante/js/sale-1212.js", "public/assets/sante/css/sale-1212.css"]) assert.doesNotMatch(read(f).replace(NO_SHAKER, ""), /shaker/i, f);
  assert.doesNotMatch(JSON.stringify(VIEW_JANUARY), /shaker/i);
});

test("best before: each card states the dates of its own products; the other campaigns state none", () => {
  const out = section();
  const lines = (id: string) => [...cardOf(out, id).match(/<p class="s12-bb">([^]*?)<\/p>/)![1]!.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(lines("JAN-A"), [esc(BOXDATE)]); assert.deepEqual(lines("JAN-B"), [CANDATE, esc(BOXDATE)]); assert.deepEqual(lines("JAN-C"), [CANDATE]);
  assert.ok(cardOf(out, "JAN-B").indexOf("s12-bb") > cardOf(out, "JAN-B").indexOf("s12-desc"), "under the contents");
  for (const v of [VIEW_1212, VIEW_XMAS, VIEW_YEAR_END]) assert.doesNotMatch(section({}, v), /Best before|s12-bb|data-s12-review|data-s12-live/i, v.title);
});

test("phases are the server's: before (buttons off), the last second (on sale), after (the strip, no price)", () => {
  const before = section({ state: "before", server_now: "2026-12-31T23:59:59+08:00" });
  assert.equal((before.match(/disabled data-s12-add="JAN-.">Available January 1</g) ?? []).length, 3);
  assert.match(section({ server_now: "2027-01-31T23:59:59+08:00" }), /<span>Buy Now<\/span>/);
  const after = section({ state: "after", server_now: "2027-02-01T00:00:00+08:00" });
  assert.match(after, /January Stock-Up Sale Has Ended\./); assert.doesNotMatch(after, /₱|s12-card|<button|<img|shaker/i);
});

const PIC = /<img class="s12-gift-pic" data-s12-gift-pic="JAN-." src="\/assets\/sante\/img\/sale-january\/shaker\.webp\?v=[0-9a-f]{8}" alt="" width="405" height="700" loading="lazy" draggable="false"( hidden)?>/;
const picOf = (out: string, id: string) => cardOf(out, id).match(PIC);

test("the shaker's picture: in all three cards while the shaker is a gift, before the gift icon it replaces", () => {
  const out = section();
  for (const id of ["JAN-A", "JAN-B", "JAN-C"]) {
    assert.ok(picOf(out, id), id); assert.equal(picOf(out, id)![1], undefined, id);
    assert.match(cardOf(out, id), /draggable="false"><svg class="s12-ico s12-ico-gift"/);
  }
  const css = read("public/assets/sante/css/sale-1212.css");
  assert.match(css, /\.s12-january \.s12-gift-pic\[hidden\], \.s12-january \.s12-gift-pic:not\(\[hidden\]\) \+ \.s12-ico-gift \{ display: none; \}/);
});

test("the shaker's picture: none visible without gifts, and another gift keeps the gift icon", () => {
  for (const bundles of [offer(LATER, []), offer(NOW, [{ code: "GIFT-MIXER", name: "Electric Mixer", qty: 1 }])]) {
    const out = section({ bundles });
    for (const id of ["JAN-A", "JAN-B", "JAN-C"]) { assert.equal(picOf(out, id)![1], " hidden", id); assert.match(cardOf(out, id), /s12-ico-gift/); }
  }
});

test("the shaker's picture: the other campaigns have none", () => {
  for (const v of [VIEW_1212, VIEW_XMAS, VIEW_YEAR_END]) assert.doesNotMatch(section({}, v), /s12-gift-pic|shaker\.webp|giftPic/, v.title);
});

for (const [title, later, hidden] of [
  ["the server stops sending gifts", offer(NOW, []), true],
  ["the server sends another gift", offer(NOW, [{ code: "GIFT-MIXER", name: "Electric Mixer", qty: 1 }]), true],
] as const) {
  test(`a page left open, ${title}: the picture goes, and comes back with the shaker`, async () => {
    const p = page({ quote: [quoteOf(later), quoteOf(later), quoteOf(FIRST, { "JAN-A": 2 }), quoteOf(FIRST, { "JAN-A": 2 })], state: [{ status: 200, body: BODY({ bundles: later }) }, { status: 200, body: BODY() }] });
    await p.settle();
    const pic = p.get('[data-s12-gift-pic="JAN-A"]');
    assert.equal(pic.hidden, hidden);
    p.adds[0]!.fire("click"); await p.settle();
    assert.equal(pic.hidden, false);
  });
}

test("a page left open, the gift goes and comes back: card, cart and checkout show nothing of it in between", async () => {
  const none = offer(NOW, []), two = { "JAN-A": 2 };
  const p = page({ quote: [quoteOf(none), quoteOf(none), quoteOf(FIRST, two), quoteOf(FIRST, two)], state: [{ status: 200, body: BODY({ bundles: none }) }, { status: 200, body: BODY() }] });
  const card = (id: string) => [p.get(`[data-s12-gift="${id}"]`).hidden, p.get(`[data-s12-gift-text="${id}"]`).textContent, p.get(`[data-s12-gift-pic="${id}"]`).hidden];
  await p.settle();
  for (const id of ["JAN-A", "JAN-B", "JAN-C"]) assert.deepEqual(card(id), [true, "", true], id);
  assert.deepEqual(shakerNodes(p), []); assert.doesNotMatch(p.lines() + p.review(), /FREE|shaker/i);
  p.adds[0]!.fire("click"); await p.settle();
  for (const id of ["JAN-A", "JAN-B", "JAN-C"]) assert.deepEqual(card(id), [false, "FREE Shaker", false], id);
  assert.match(p.lines(), /FREE Shaker/); assert.match(p.review(), /FREE 2 x Shaker/);
});

/* ---- the Home, the proxy and My Purchases ---- */
type Reply = { status: number; body: unknown; wait?: Promise<void> };
function fake(replies: Record<string, Reply[]>) {
  const calls: string[] = [];
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    calls.push(route);
    const next = (replies[route] ?? []).shift();
    if (!next) return Promise.reject(new Error(`unexpected call: ${route}`));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>, request: Request, token = TOKEN): Dash => ({ site: SITE, call: { request, host: "demo.negosyotest.com", visitor_ip: "203.0.113.9", member_token: token, binding: "", env: fullEnv }, calls: { env, fetchImpl: f.fetchImpl, log: () => {} } }) as unknown as Dash;
const MEMBER = { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true };
const me = (over: Record<string, unknown> = {}): Reply => ({ status: 200, body: { member: { ...MEMBER, ...over } } });
const HOME = (who: Reply): Record<string, Reply[]> => ({ "member/me": [who], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }], "member/notices": [{ status: 200, body: { notices: [] } }],
  "sale-january/state": [{ status: 200, body: BODY() }], "sale-year-end/state": [{ status: 200, body: BODY({ state: "after", campaign: "year_end_2026" }) }] });
const home = async (who: Reply, token = TOKEN) => homePage(dashOf(fake(HOME(who)), new Request("http://www.santetest.com/dashboard/"), token));

test("Year-End stays the sale shown until 00:00 January 1 Manila; January from then on", async () => {
  const ye = (over: Record<string, unknown>) => ({ campaign: CAMPAIGN_YEAR_END, state: state({ campaign: "year_end_2026", ...over }) });
  const jan = (over: Record<string, unknown>) => ({ campaign: CAMPAIGN_JANUARY, state: state(over) });
  assert.equal(pickSale([jan({ state: "before", server_now: "2026-12-31T23:59:59+08:00" }), ye({ state: "during" })])!.campaign, CAMPAIGN_YEAR_END);
  assert.equal(pickSale([jan({ state: "during", server_now: "2027-01-01T00:00:00+08:00" }), ye({ state: "after" })])!.campaign, CAMPAIGN_JANUARY);
});

test("Home: a member gets the January block; an affiliate keeps the membership card and no sale; a signed-out visitor is sent away", async () => {
  const member = await (await home(me())).text();
  assert.match(member, /class="s12 s12-yearend s12-january" id="s12"/); assert.match(member, /js\/sale-1212\.js/);
  const affiliate = await (await home(me({ membership_type: "affiliate" }))).text();
  assert.doesNotMatch(affiliate, /id="s12"|January Stock-Up|sale-january|₱1,776|Best before/); assert.match(affiliate, /Become a Sant[^<]*member/i);
  const out = await home(me(), "");
  assert.ok(out.status >= 300 && out.status < 400); assert.doesNotMatch(await out.text(), /January|₱/);
});

test("proxy, return and old order address: Django's sale-january/", async () => {
  const f = fake({ "sale-january/quote": [{ status: 200, body: { total_centavos: 177600 } }], "member/me": [me()] });
  const req = new Request("http://www.santetest.com/dashboard/sale-january/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: [{ id: "JAN-A", qty: 1 }] }) });
  assert.equal((await saleApi(dashOf(f, req), ["quote"], CAMPAIGN_JANUARY)).status, 200);
  assert.equal(f.calls[0], "sale-january/quote");
  assert.equal(saleReturnPage(dashOf(f, new Request("http://www.santetest.com/dashboard/sale-january/return/?order=ord_9"))).headers.get("location"), "/dashboard/purchases/#order-ord_9");
  assert.equal((await saleOrderPage(dashOf(f, new Request("http://www.santetest.com/")), "ord_9")).headers.get("location"), "/dashboard/purchases/#order-ord_9");
  for (const r of ["api/[...path]", "return", "orders", "orders/[id]"]) assert.doesNotMatch(read(`src/app/dashboard/sale-january/${r}/route.ts`), /year-end|YEAR_END/i, r);
  assert.match(read("src/app/dashboard/sale-january/api/[...path]/route.ts"), /saleApi\(d, path, CAMPAIGN_JANUARY\)/);
});

const row = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({ id: "ord_9", order_number: "JAN-0001", status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: 177600, shipping_charged_centavos: 0, total_centavos: 177600, created_at: "2027-01-05T05:00:00Z", ...over });
const detail = (id: string, code: string, gift: boolean): Reply => ({ status: 200, body: { ...row({ id }), receiver_name: "Juan", receiver_mobile: "+639171234567", delivery_address: "1 Main St", courier: "", tracking_no: "", shipped_on: "", delivered_on: "", cancel_note: "", invoice_url: "", can_pay_again: false, returned: false,
  lines: [{ code, name: "Barley 10's Stock-Up Pack", quantity: 1, srp_centavos: 444000, line_srp_total_centavos: 444000, line_charged_centavos: 177600 },
    ...(gift ? [{ code: "GIFT-SHAKER", name: "FREE Shaker", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 }] : [])] } });

test("My Purchases: both kinds of line code; gifts are mentioned only when that order's own lines show one", async () => {
  const bare = purchasesTimeline({ cards: [], name: "Juan", tier: "member", store: "Santé", noPurchaseLine: "x", january: [row()] }).value;
  assert.match(bare, /January Stock-Up Sale order/); assert.doesNotMatch(bare, /gift|shaker/i); assert.match(bare, /Purchases<\/span><b>1</);
  const replies = { "member/me": [me()], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], "member/orders": [{ status: 200, body: { cards: [] } }],
    "sale-january/orders": [{ status: 200, body: { orders: [row({ id: "ord_s" }), row({ id: "ord_p", order_number: "JAN-0002" })] } }],
    "sale-january/orders/ord_s": [detail("ord_s", "JAN-A-S", true)], "sale-january/orders/ord_p": [detail("ord_p", "JAN-A", false)] };
  const out = await (await purchasesPage(dashOf(fake(replies), new Request("http://www.santetest.com/dashboard/purchases/")))).text();
  const card = (id: string) => out.slice(out.indexOf(`id="order-${id}"`)).split('data-mp-order="')[1]!.split("</article>")[0]!;
  assert.match(card("ord_s"), /Includes your FREE Shaker\./); assert.doesNotMatch(card("ord_s"), /FREE gifts/); assert.match(card("ord_s"), /&times;1 FREE Shaker/);
  assert.doesNotMatch(card("ord_p"), /gift|shaker/i); assert.match(card("ord_p"), /&times;1 Barley 10&#x27;s Stock-Up Pack/);
});

/* ---- the page script: a page left open while the server's offer changes ---- */
type Node = {
  hidden: boolean; disabled: boolean; value: string; textContent: string;
  setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; fire(type: string): void;
  querySelector(sel: string): Node | null; querySelectorAll(sel: string): Node[];
};
const quoteOf = (bundles: Bundle[], lines: Record<string, number> = { "JAN-A": 1 }): Reply => {
  let total = 0, retail = 0;
  const out = Object.entries(lines).map(([id, qty]) => { const b = bundles.find((x) => x.id === id)!; total += b.price_centavos * qty; retail += b.retail_centavos * qty; return { id, qty, gifts: b.gifts, unit_price_centavos: b.price_centavos }; });
  return { status: 200, body: { lines: out, retail_total_centavos: retail, discount_centavos: retail - total, total_centavos: total, fingerprint: `fp_${total}_${bundles[0]!.gifts.length}` } };
};
const PRICES_CHANGED: Reply = { status: 409, body: { error: { code: "prices_changed", message: "The prices changed." } } };
const PRICE_LINE = "Prices have changed. Please review your new total before paying.";
const BUNDLE_LINE = "This bundle has changed. Please check what is included and your total before paying.";

const KEY = "idem-key-1";
/* The browser the page runs in: `store` is its localStorage (shared by two pages that are two tabs, or a page and its reload), `idem` the data-idem this page view was served with. */
type Browser = { store?: Map<string, string>; idem?: string; blocked?: boolean; touched?: string[]; now?: string };
function page(replies: Record<string, Reply[]>, saved: Record<string, number> = { "JAN-A": 1 }, view = VIEW_JANUARY, session = new Map<string, string>(), browser: Browser = {}) {
  const doc = makeDocument() as unknown as { createElement(tag: string): Node };
  const found = new Map<string, Node>();
  const get = (sel: string): Node => {
    if (!found.has(sel)) {
      const n = doc.createElement("div");
      n.querySelector = (s: string) => (s.includes(":not([hidden])") ? null : get(`${sel} ${s}`));
      n.querySelectorAll = () => [];
      found.set(sel, n);
    }
    return found.get(sel)!;
  };
  const adds = FIRST.map((b) => { const n = doc.createElement("button"); n.setAttribute("data-s12-add", b.id); return n; });
  const data = doc.createElement("script");
  data.textContent = section(browser.now ? { server_now: browser.now } : {}, view).match(/id="s12-data">([^]*?)<\/script>/)![1]!;
  const store = browser.store ?? new Map<string, string>();
  store.set(view.storageKey, JSON.stringify(saved));
  get("view:checkout").setAttribute("data-idem", browser.idem ?? KEY);
  const timers: ((() => void) | null)[] = [], waits: number[] = [];
  const calls: string[] = [], placed: FormData[] = [];
  const reloads: number[] = [], assigned: string[] = [];
  /* the browser's clock stands still until the test moves it; the countdown counts from the server's */
  let clock = Date.now(), tick = (): void => {};
  const shown: ((e: { persisted: boolean }) => void)[] = [];
  class Clock extends Date { static override now(): number { return clock; } }
  const document = Object.assign(doc, { querySelector: (s: string) => get(s.replace(/^\[data-s12-view="(\w+)"\]$/, "view:$1")), querySelectorAll: (s: string) => (s === "[data-s12-add]" ? adds : /^\[data-s12-|^#s12-h$/.test(s) ? [get(s)] : []), getElementById: (id: string) => (id === "s12-data" ? data : get("#" + id)), documentElement: doc.createElement("html") });
  const touch = (k: string): void => { browser.touched?.push(k); };
  const localStorage = { getItem: (k: string) => { touch(k); return store.get(k) ?? null; }, setItem: (k: string, v: string) => { touch(k); store.set(k, v); }, removeItem: (k: string) => { touch(k); store.delete(k); } };
  /* crypto as a plain-http page has it: getRandomValues only, no randomUUID */
  const window = { crypto: { getRandomValues: (a: Uint8Array) => webcrypto.getRandomValues(a) }, get localStorage() { if (browser.blocked) throw new Error("SecurityError"); return localStorage; }, sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => { session.set(k, v); }, removeItem: (k: string) => { session.delete(k); } }, location: { assign: (to: string) => { assigned.push(to); }, reload: () => { reloads.push(1); } }, addEventListener: (type: string, f: (e: { persisted: boolean }) => void) => { if (type === "pageshow") shown.push(f); } };
  const fetch = (url: string, init: { body: unknown }) => {
    const kind = url.endsWith("/quote") ? "quote" : url.endsWith("/state") ? "state" : "place";
    calls.push(kind);
    if (kind === "place") placed.push(init.body as FormData);
    const next = replies[kind]?.shift();
    if (!next) throw new Error("unexpected " + url);
    if (next.status === 0) return Promise.reject(new TypeError("Failed to fetch"));
    const answer = { status: next.status, ok: next.status < 400, json: () => Promise.resolve(next.body) };
    return next.wait ? next.wait.then(() => answer) : Promise.resolve(answer);
  };
  vm.runInNewContext(read("public/assets/sante/js/sale-1212.js"), { window, document, fetch, FormData, setTimeout: (f: () => void, ms: number) => { waits.push(ms); return timers.push(f); }, clearTimeout: (n: number) => { timers[n - 1] = null; }, setInterval: (f: () => void) => { tick = f; return 0; }, Date: Clock });
  const msg = get("[data-s12-msg]");
  return {
    get, calls, placed, reloads, assigned, adds, waits,
    /** `ms` pass and the countdown's interval fires */
    pass(ms: number) { clock += ms; tick(); },
    pageshow(persisted: boolean) { shown.forEach((f) => f({ persisted })); },
    cart: () => store.get(view.storageKey),
    said: () => (msg.hidden ? "" : msg.textContent),
    async settle() { for (let i = 0; i < 6; i++) { for (let t = 0; t < timers.length; t++) { const f = timers[t]; timers[t] = null; f?.(); } await new Promise((r) => setImmediate(r)); } },
    proceed: get("[data-s12-proceed]"),
    lines: () => get("[data-s12-lines]").textContent,
    review: () => get("[data-s12-review]").textContent,
    form: get("view:checkout"),
    fill() {
      for (const id of ["s12-name", "s12-province", "s12-city", "s12-barangay", "s12-line", "s12-landmark"]) get("#" + id).value = "x";
      get("#s12-mobile").value = "9171234567"; get("#s12-zip").value = "1210";
    },
  };
}

/* The cart's and the checkout summary's own elements that would show a gift: its words' holder, or a picture of the shaker. */
type Drawn = { src?: string; classList: { contains(c: string): boolean } };
const shakerNodes = (p: { get(sel: string): unknown }): Drawn[] => ["[data-s12-lines]", "[data-s12-review]"].flatMap((s) => (p.get(s) as { all(): Drawn[] }).all())
  .filter((n) => n.classList.contains("s12-line-gift") || n.classList.contains("s12-gift-pic") || n.classList.contains("s12-ico-gift") || /shaker/i.test(n.src ?? ""));

test("cart and checkout summary: best-before and the gift on each line before paying", async () => {
  const all = { "JAN-A": 1, "JAN-B": 2, "JAN-C": 1 };
  const p = page({ quote: [quoteOf(FIRST, all)] }, all);
  await p.settle();
  for (const text of [p.lines(), p.review()]) {
    assert.equal(text.split(BOXDATE).length - 1, 2, "A and B"); assert.equal(text.split(CANDATE).length - 1, 2, "B and C"); assert.match(text, /FREE Shaker/);
  }
  assert.match(p.review(), /2 x Barley Combo Pack/); assert.match(p.review(), /FREE 2 x Shaker/); assert.match(p.review(), /Total to pay₱8,032/);
  assert.equal(p.proceed.disabled, false); assert.equal(p.said(), "");
});

for (const [title, later, line] of [
  ["price and gifts change", offer(LATER, []), BUNDLE_LINE],
  ["gifts change alone", offer(NOW, []), BUNDLE_LINE],
  ["price changes alone", offer(LATER, [SHAKER]), PRICE_LINE],
] as const) {
  test(`a page left open, ${title}: the quote differs, the page is redrawn from state/, and the buyer is asked to review`, async () => {
    const p = page({ quote: [quoteOf(later), quoteOf(later)], state: [{ status: 200, body: BODY({ bundles: later }) }] });
    await p.settle();
    assert.deepEqual(p.calls, ["quote", "state", "quote"]);
    assert.equal(p.said(), line);
    const price = `₱${(later[0]!.price_centavos / 100).toLocaleString("en-US")}`, pct = `${salePercent(parseState(BODY({ bundles: later }))!.bundles)}%`;
    assert.equal(p.get('[data-s12-price="JAN-A"]').textContent, price);
    assert.equal(p.get('[data-s12-live="pct"]').textContent, pct);
    assert.equal(p.get('[data-s12-live="discount"]').textContent, `January Discount (${pct})`);
    assert.equal(p.get('[data-s12-live="trust"]').textContent, `${pct} OFF Stock-Up Bundles`);
    assert.equal(p.get('[data-s12-badge="JAN-A"] b').textContent, pct);
    assert.equal(p.get('[data-s12-gift="JAN-A"]').hidden, later[0]!.gifts.length === 0);
    assert.equal(p.get('[data-s12-gift-text="JAN-A"]').textContent, later[0]!.gifts.length ? "FREE Shaker" : "");
    assert.equal(p.get("[data-s12-total]").textContent, price);
    for (const text of [p.lines(), p.review()]) { assert.ok(text.includes(BOXDATE), "dates stay"); assert.equal(/Shaker/.test(text), later[0]!.gifts.length > 0); }
    assert.equal(p.proceed.disabled, false, "after the review the new total can be paid");
  });
}

test("prices_changed on placement: back to the cart with the new figures; the next order carries the new fingerprint", async () => {
  const later = offer(LATER, []);
  const p = page({ quote: [quoteOf(FIRST), quoteOf(later)], place: [PRICES_CHANGED, { status: 200, body: { order_id: "o", order_number: "JAN-1", invoice_url: "" } }], state: [{ status: 200, body: BODY({ bundles: later }) }] });
  await p.settle();
  p.fill(); p.proceed.fire("click"); assert.equal(p.form.hidden, false);
  p.form.fire("submit"); await p.settle();
  assert.deepEqual(p.calls, ["quote", "place", "state", "quote"]);
  assert.equal(p.form.hidden, true); assert.equal(p.said(), BUNDLE_LINE); assert.equal(p.get("[data-s12-total]").textContent, "₱1,332");
  p.proceed.fire("click"); p.form.fire("submit"); await p.settle();
  assert.equal(p.placed.length, 2); assert.notEqual(p.placed[1]!.get("fingerprint"), p.placed[0]!.get("fingerprint"));
  assert.deepEqual(p.placed.map((f) => f.get("submit_key")), ["idem-key-1", "idem-key-1"]);
});

test("nothing can be placed while the figures differ: a failed state/ reloads the page; a quote that keeps differing stops", async () => {
  const later = offer(LATER, []);
  const failed = page({ quote: [quoteOf(later)], state: [{ status: 503, body: {} }] });
  await failed.settle();
  assert.equal(failed.reloads.length, 1); assert.equal(failed.proceed.disabled, true);
  failed.fill(); failed.form.fire("submit"); assert.equal(failed.placed.length, 0);
  const stuck = page({ quote: [quoteOf(later), quoteOf(later), quoteOf(later)], state: [{ status: 200, body: BODY() }, { status: 200, body: BODY() }] });
  await stuck.settle();
  assert.equal(stuck.proceed.disabled, true); assert.match(stuck.said(), /Please refresh the page\.$/); assert.deepEqual(stuck.calls, ["quote", "state", "quote", "state", "quote"]);
});

test("when the page has to be loaded again, the buyer is still asked to review, once", async () => {
  const session = new Map<string, string>();
  const first = page({ quote: [quoteOf(offer(LATER, []))], state: [{ status: 503, body: {} }] }, { "JAN-A": 1 }, VIEW_JANUARY, session);
  await first.settle();
  assert.equal(first.reloads.length, 1);
  const second = page({ quote: [quoteOf(FIRST)] }, { "JAN-A": 1 }, VIEW_JANUARY, session);
  await second.settle();
  assert.equal(second.said(), BUNDLE_LINE); assert.equal(second.proceed.disabled, false);
  const third = page({ quote: [quoteOf(FIRST)] }, { "JAN-A": 1 }, VIEW_JANUARY, session);
  await third.settle();
  assert.equal(third.said(), "");
});

test("other campaigns are unchanged: no state/ read, no review line, no dates", async () => {
  const p = page({ quote: [quoteOf(offer(LATER, []))] }, { "JAN-A": 1 }, VIEW_YEAR_END);
  await p.settle();
  assert.deepEqual(p.calls, ["quote"]); assert.equal(p.said(), ""); assert.doesNotMatch(p.lines(), /Best before/);
  assert.equal(CAMPAIGN_YEAR_END.key, "yearend");
});

/* ---- a second Place Order: the server's "earlier" (January only) ---- */
const PLACED = { order_id: "ord_1", order_number: "JAN-0001", replay: false, invoice_url: "https://checkout.xendit.co/web/x" };
const earlierReply = (earlier: string): Reply => ({ status: 200, body: { ...PLACED, replay: true, invoice_url: null, earlier } });
type Tree = Node & { childNodes: (Node & { textContent: string })[] };
async function order(replies: Record<string, Reply[]>, view = VIEW_JANUARY, browser: Browser = {}) {
  const p = page(replies, { "JAN-A": 1 }, view, new Map(), browser);
  await p.settle();
  p.fill(); p.proceed.fire("click");
  const box = p.get("view:checkout [data-s12-co-err]") as Tree;
  return { ...p, box, send: async () => { p.form.fire("submit"); await p.settle(); } };
}
const sent = (f: FormData) => [f.get("submit_key"), f.get("fingerprint"), f.get("lines")];

for (const [earlier, words] of [
  ["paid", "Your earlier order JAN-0001 is already paid. We did not place a second order. See your earlier order."],
  ["open", "Your earlier order JAN-0001 is still open, so we did not place a new one. Please try again in a moment, or see your earlier order."],
] as const) {
  test(`earlier "${earlier}": the plain message with a link, no redirect, no "order placed", the cart stays`, async () => {
    const p = await order({ quote: [quoteOf(FIRST)], place: [earlierReply(earlier)] });
    await p.send();
    assert.equal(p.box.hidden, false); assert.equal(p.box.textContent, words);
    assert.equal(p.box.childNodes[1]!.getAttribute("href"), "/dashboard/purchases/#order-ord_1");
    assert.deepEqual(p.assigned, []); assert.equal(p.get("[data-s12-placed-no]").textContent, "");
    assert.equal(p.form.hidden, false); assert.equal(p.cart(), JSON.stringify({ "JAN-A": 1 }));
  });
}

test("earlier \"open\", then trying again succeeds: the message goes, the same key and fingerprint are sent, then payment", async () => {
  const p = await order({ quote: [quoteOf(FIRST)], place: [earlierReply("open"), { status: 200, body: PLACED }] });
  await p.send(); await p.send();
  assert.deepEqual(sent(p.placed[1]!), sent(p.placed[0]!)); assert.equal(p.placed[1]!.get("submit_key"), KEY);
  assert.equal(p.box.textContent, ""); assert.equal(p.box.hidden, true);
  assert.deepEqual(p.assigned, [PLACED.invoice_url]); assert.equal(p.cart(), "{}");
});

for (const [title, lost] of [["a failed call", { status: 0, body: {} }], ["a timed-out call", { status: 503, body: { error: { code: "unavailable", message: "Please try again shortly." } } }]] as const) {
  test(`a lost answer (${title}), then an exact retry: the same submit_key and fingerprint`, async () => {
    const p = await order({ quote: [quoteOf(FIRST)], place: [lost, { status: 200, body: PLACED }] });
    await p.send(); assert.equal(p.box.hidden, false); assert.equal(p.cart(), JSON.stringify({ "JAN-A": 1 }));
    await p.send();
    assert.deepEqual(sent(p.placed[1]!), sent(p.placed[0]!)); assert.equal(p.placed[1]!.get("submit_key"), KEY);
    assert.deepEqual(p.assigned, [PLACED.invoice_url]);
  });
}

test("a changed cart clears the message and sends the same submit_key with the new fingerprint", async () => {
  const p = await order({ quote: [quoteOf(FIRST), quoteOf(FIRST, { "JAN-A": 2 })], place: [earlierReply("open"), { status: 200, body: PLACED }] });
  await p.send();
  p.adds[0]!.fire("click");
  assert.equal(p.box.textContent, ""); assert.equal(p.box.hidden, true);
  await p.settle(); p.proceed.fire("click"); await p.send();
  assert.equal(p.placed[1]!.get("submit_key"), KEY); assert.equal(p.placed[0]!.get("submit_key"), KEY);
  assert.notEqual(p.placed[1]!.get("fingerprint"), p.placed[0]!.get("fingerprint"));
});

test("Year-End ignores \"earlier\": it goes on to payment as before", async () => {
  const p = await order({ quote: [quoteOf(FIRST)], place: [earlierReply("paid")] }, VIEW_YEAR_END);
  await p.send();
  assert.equal(p.box.textContent, ""); assert.equal(p.get("[data-s12-placed-no]").textContent, "JAN-0001");
  assert.deepEqual(p.assigned, ["/dashboard/purchases/#order-ord_1"]); assert.equal(p.cart(), "{}");
});

/* ---- the submit_key is kept beside the cart (January only): a reload or a second tab still names the same order ---- */
const SLOT = `${VIEW_JANUARY.storageKey}_submit`;
const LOST: Reply = { status: 0, body: {} };
const OK: Reply = { status: 200, body: PLACED };
const ONE = quoteOf(FIRST), TWO = quoteOf(FIRST, { "JAN-A": 2 });
const keyOf = (f: FormData) => f.get("submit_key") as string;
type Opened = Awaited<ReturnType<typeof order>>;
/** The buyer changes the cart, waits for the quote and goes to the checkout again. */
const change = async (p: Opened) => { p.adds[0]!.fire("click"); await p.settle(); p.proceed.fire("click"); };
const fresh = (key: string, ...old: string[]) => { assert.match(key, /^[A-Za-z0-9_-]{1,64}$/); for (const o of old) assert.notEqual(key, o); };

test("a reload after a lost answer sends the same key", async () => {
  const store = new Map<string, string>();
  const first = await order({ quote: [ONE], place: [LOST] }, VIEW_JANUARY, { store });
  await first.send();
  const reloaded = await order({ quote: [ONE], place: [OK] }, VIEW_JANUARY, { store, idem: "idem-key-2" });
  await reloaded.send();
  assert.equal(keyOf(first.placed[0]!), KEY); assert.equal(keyOf(reloaded.placed[0]!), KEY);
});

test("two pages open on the same storage send the same key; the second still sends it after the first placed its order, and the next page view has a new one", async () => {
  const store = new Map<string, string>();
  const a = await order({ quote: [ONE], place: [OK] }, VIEW_JANUARY, { store });
  const b = await order({ quote: [ONE], place: [LOST, LOST] }, VIEW_JANUARY, { store, idem: "idem-key-2" });
  await b.send();
  await a.send();
  await b.send();
  assert.deepEqual([keyOf(a.placed[0]!), keyOf(b.placed[0]!), keyOf(b.placed[1]!)], [KEY, KEY, KEY]);
  fresh(store.get(SLOT)!, KEY, "idem-key-2");
  const next = await order({ quote: [ONE], place: [OK] }, VIEW_JANUARY, { store, idem: "idem-key-3" });
  const kept = store.get(SLOT)!;
  await next.send();
  assert.equal(keyOf(next.placed[0]!), kept);
});

test("after a placed order the same page takes a new key and keeps it", async () => {
  const store = new Map<string, string>();
  const p = await order({ quote: [ONE, ONE], place: [OK, LOST] }, VIEW_JANUARY, { store });
  await p.send(); await change(p); await p.send();
  fresh(keyOf(p.placed[1]!), KEY); assert.equal(store.get(SLOT), keyOf(p.placed[1]!));
});

test("after a placed order another tab's newer key is taken, not overwritten", async () => {
  const store = new Map<string, string>();
  const p = await order({ quote: [ONE, ONE], place: [OK, LOST] }, VIEW_JANUARY, { store });
  store.set(SLOT, "other-tab-key");
  await p.send();
  assert.equal(store.get(SLOT), "other-tab-key");
  await change(p); await p.send();
  assert.equal(keyOf(p.placed[1]!), "other-tab-key");
});

test("after \"paid\": the message and the cart stay, pressing again unchanged sends the same key, a changed cart takes a new one", async () => {
  const store = new Map<string, string>();
  const p = await order({ quote: [ONE, TWO], place: [earlierReply("paid"), earlierReply("paid"), LOST] }, VIEW_JANUARY, { store });
  await p.send();
  assert.equal(store.has(SLOT), false); assert.match(p.box.textContent, /already paid/); assert.equal(p.cart(), JSON.stringify({ "JAN-A": 1 }));
  await p.send();
  assert.equal(keyOf(p.placed[1]!), KEY); assert.match(p.box.textContent, /already paid/); assert.equal(store.has(SLOT), false);
  await change(p); await p.send();
  fresh(keyOf(p.placed[2]!), KEY); assert.equal(store.get(SLOT), keyOf(p.placed[2]!));
});

test("after \"paid\", a reload takes a new key, so the buyer can order again", async () => {
  const store = new Map<string, string>();
  const p = await order({ quote: [ONE], place: [earlierReply("paid")] }, VIEW_JANUARY, { store });
  await p.send();
  const reloaded = await order({ quote: [ONE], place: [OK] }, VIEW_JANUARY, { store, idem: "idem-key-2" });
  await reloaded.send();
  assert.equal(keyOf(reloaded.placed[0]!), "idem-key-2"); assert.deepEqual(reloaded.assigned, [PLACED.invoice_url]);
});

test("a cart changed while the \"paid\" answer was on its way takes a new key", async () => {
  const p = await order({ quote: [ONE, TWO], place: [earlierReply("paid"), LOST] });
  p.form.fire("submit"); p.adds[0]!.fire("click"); await p.settle();
  p.proceed.fire("click"); await p.send();
  fresh(keyOf(p.placed[1]!), KEY);
});

test("\"paid\" in one tab leaves another tab's newer key in storage", async () => {
  const store = new Map<string, string>();
  const p = await order({ quote: [ONE, TWO], place: [earlierReply("paid"), LOST] }, VIEW_JANUARY, { store });
  store.set(SLOT, "other-tab-key");
  await p.send();
  assert.equal(store.get(SLOT), "other-tab-key");
  await change(p); await p.send();
  assert.equal(keyOf(p.placed[1]!), "other-tab-key");
});

for (const [title, reply] of [
  ["earlier open", earlierReply("open")], ["a lost answer", LOST], ["prices changed", PRICES_CHANGED],
  ["sold out", { status: 409, body: { error: { code: "sold_out", message: "Sold out." } } }],
  ["sale ended", { status: 409, body: { error: { code: "sale_ended", message: "Ended." } } }],
  ["not eligible", { status: 403, body: { error: { code: "not_eligible", message: "No." } } }],
  ["a field refusal", { status: 400, body: { error: { code: "invalid", fields: { line: "Too long." } } } }],
] as const) {
  test(`the key stays after ${title}, even with a changed cart and a reload`, async () => {
    const store = new Map<string, string>();
    const p = await order({ quote: [ONE, TWO, TWO], place: [reply, LOST], state: [{ status: 200, body: BODY() }] }, VIEW_JANUARY, { store });
    await p.send();
    assert.equal(store.get(SLOT), KEY);
    await p.settle(); await change(p); await p.send();
    assert.equal(keyOf(p.placed[1]!), KEY); assert.equal(store.get(SLOT), KEY);
  });
}

test("blocked storage: the page's data-idem is sent, and ordering works", async () => {
  const p = page({ quote: [ONE], place: [LOST, OK] }, { "JAN-A": 1 }, VIEW_JANUARY, new Map(), { blocked: true });
  p.adds[0]!.fire("click"); await p.settle();
  p.fill(); p.proceed.fire("click");
  p.form.fire("submit"); await p.settle(); p.form.fire("submit"); await p.settle();
  assert.deepEqual(p.placed.map(keyOf), [KEY, KEY]); assert.deepEqual(p.assigned, [PLACED.invoice_url]);
});

test("a stored value that is not a key is replaced by the page's own", async () => {
  const store = new Map([[SLOT, "x".repeat(65)]]);
  const p = await order({ quote: [ONE], place: [LOST] }, VIEW_JANUARY, { store });
  await p.send();
  assert.equal(keyOf(p.placed[0]!), KEY); assert.equal(store.get(SLOT), KEY);
});

test("no randomUUID: it does not exist on plain http", () => {
  assert.doesNotMatch(read("public/assets/sante/js/sale-1212.js"), /randomUUID/);
});

for (const view of [VIEW_1212, VIEW_XMAS, VIEW_YEAR_END]) {
  test(`${view.title}: no kept key is read or written, data-idem is sent as today`, async () => {
    const slot = `${view.storageKey}_submit`, touched: string[] = [], store = new Map([[slot, "not-for-this-campaign"]]);
    const p = await order({ quote: [ONE, ONE], place: [earlierReply("paid"), LOST] }, view, { store, touched });
    await p.send(); await change(p);
    p.form.setAttribute("data-idem", "idem-as-served-now");
    await p.send();
    assert.deepEqual(p.placed.map(keyOf), [KEY, "idem-as-served-now"]);
    assert.deepEqual([...new Set(touched)], [view.storageKey]); assert.equal(store.get(slot), "not-for-this-campaign");
  });
}

/* ---- free shakers run out (January only): the quote's "gifts_out" ---- */
/** The backend's answer when the whole cart cannot get its shakers: no gifts on any line, "gifts_out", the fingerprint of the offer without them. */
const quoteOut = (bundles: Bundle[], lines: Record<string, number> = { "JAN-A": 1 }): Reply => {
  const q = quoteOf(bundles.map((b) => ({ ...b, gifts: [] })), lines);
  const body = q.body as { total_centavos: number };
  return { status: 200, body: { ...body, fingerprint: `fp_ns_${body.total_centavos}`, gifts_out: [{ code: SHAKER.code, name: SHAKER.name }] } };
};
const notice = (p: ReturnType<typeof page>) => { const n = p.get("[data-s12-nogift]"); return n.hidden ? "" : n.textContent; };
const STATE = (bundles: Bundle[]): Reply => ({ status: 200, body: BODY({ bundles }) });

test("the cart's line for it stands above the total, only in January", () => {
  const out = section();
  assert.ok(out.indexOf("data-s12-nogift") > 0 && out.indexOf("data-s12-nogift") < out.indexOf('class="s12-drawer-total"'));
  assert.match(out, /<p class="s12-line-desc" data-s12-nogift role="status" hidden><\/p>/);
  for (const v of [VIEW_1212, VIEW_XMAS, VIEW_YEAR_END]) {
    assert.doesNotMatch(section({}, v), /data-s12-nogift/, v.title);
    assert.match(section({}, v), /<footer class="s12-drawer-foot" data-s12-foot>\n    <div class="s12-drawer-total">/, `${v.title}: not even an empty line is added`);
  }
});

test("gifts_out: no shaker on any line, the one sentence in cart and checkout above the total, no re-read, and the order goes with that fingerprint", async () => {
  const all = { "JAN-A": 1, "JAN-B": 2 };
  const p = page({ quote: [quoteOut(FIRST, all)], place: [OK] }, all);
  await p.settle();
  assert.deepEqual(p.calls, ["quote"]); assert.equal(p.said(), ""); assert.equal(p.proceed.disabled, false);
  assert.equal(notice(p), NO_SHAKER);
  for (const text of [p.lines(), p.review()]) { assert.doesNotMatch(text, /FREE/); assert.ok(text.includes(BOXDATE)); }
  assert.deepEqual(shakerNodes(p), []);
  const review = p.review();
  assert.equal(review.split(NO_SHAKER).length - 1, 1); assert.ok(review.indexOf(NO_SHAKER) < review.indexOf("Total to pay"));
  p.fill(); p.proceed.fire("click"); p.form.fire("submit"); await p.settle();
  assert.equal(p.placed[0]!.get("fingerprint"), "fp_ns_579200"); assert.deepEqual(p.assigned, [PLACED.invoice_url]);
  assert.equal(notice(p), "", "the emptied cart says nothing");
});

test("a later quote without gifts_out: the sentence goes and the shaker returns", async () => {
  const p = page({ quote: [quoteOut(FIRST), quoteOf(FIRST, { "JAN-A": 2 })] });
  await p.settle();
  assert.equal(notice(p), NO_SHAKER);
  p.adds[0]!.fire("click"); await p.settle();
  assert.equal(notice(p), ""); assert.match(p.lines(), /FREE Shaker/); assert.match(p.review(), /FREE 2 x Shaker/); assert.ok(!p.review().includes(NO_SHAKER));
  assert.deepEqual(p.calls, ["quote", "quote"]); assert.equal(p.said(), "");
});

for (const [title, left] of [["some shakers left", FIRST], ["none left", offer(NOW, [])]] as const) {
  test(`prices_changed only because of the shakers (${title}): back in the cart with the sentence, no "changed" text, and the order can be placed at once`, async () => {
    const p = await order({ quote: [ONE, quoteOut(FIRST)], place: [PRICES_CHANGED, OK], state: [STATE(left)] });
    await p.send();
    assert.deepEqual(p.calls, ["quote", "place", "state", "quote"]);
    assert.equal(p.form.hidden, true); assert.equal(p.said(), ""); assert.equal(notice(p), NO_SHAKER); assert.doesNotMatch(p.lines(), /FREE/);
    assert.equal(p.box.textContent, ""); assert.equal(p.proceed.disabled, false);
    assert.equal(p.get('[data-s12-gift="JAN-A"]').hidden, left[0]!.gifts.length === 0);
    p.proceed.fire("click"); await p.send();
    assert.equal(p.placed[1]!.get("fingerprint"), "fp_ns_177600"); assert.deepEqual(p.assigned, [PLACED.invoice_url]);
  });
}

const FAILED: Reply = { status: 503, body: { error: { code: "unavailable", message: "Please try again shortly." } } };
for (const [title, failed] of [["a 503", FAILED], ["a network failure", LOST]] as const) {
  test(`a shaker-only refusal, then ${title} on the new quote: nothing can be placed, and the next good quote shows only the shaker sentence`, async () => {
    const p = await order({ quote: [ONE, failed, quoteOut(FIRST)], place: [PRICES_CHANGED, OK], state: [STATE(FIRST)] });
    await p.send();
    assert.doesNotMatch(p.said(), /changed/); assert.equal(p.proceed.disabled, true);
    await p.send(); assert.equal(p.placed.length, 1, "no order while it waits");
    p.get("[data-s12-open]").fire("click"); await p.settle();
    assert.equal(p.said(), ""); assert.equal(notice(p), NO_SHAKER); assert.equal(p.proceed.disabled, false);
    p.proceed.fire("click"); await p.send();
    assert.equal(p.placed[1]!.get("fingerprint"), "fp_ns_177600"); assert.deepEqual(p.assigned, [PLACED.invoice_url]);
  });
}

test("a real price difference after a failed quote still shows the review line; no order can be placed while it waits", async () => {
  const later = offer(LATER, [SHAKER]);
  const p = await order({ quote: [ONE, FAILED, quoteOut(later)], place: [PRICES_CHANGED], state: [STATE(later)] });
  await p.send();
  assert.equal(p.proceed.disabled, true);
  await p.send(); assert.equal(p.placed.length, 1);
  p.get("[data-s12-open]").fire("click"); await p.settle();
  assert.equal(p.said(), PRICE_LINE); assert.equal(notice(p), NO_SHAKER); assert.equal(p.get("[data-s12-total]").textContent, "₱1,332");
});

test("prices_changed with a real price difference and no shakers left: the price line as today, with the sentence", async () => {
  const p = await order({ quote: [ONE, quoteOut(offer(LATER, []))], place: [PRICES_CHANGED], state: [STATE(offer(LATER, [SHAKER]))] });
  await p.send();
  assert.equal(p.said(), PRICE_LINE); assert.equal(notice(p), NO_SHAKER); assert.equal(p.get("[data-s12-total]").textContent, "₱1,332");
});

test("prices_changed on an order already without a shaker, the figures unchanged: the line as today", async () => {
  const p = await order({ quote: [quoteOut(FIRST), quoteOut(FIRST)], place: [PRICES_CHANGED], state: [STATE(FIRST)] });
  await p.send();
  assert.equal(p.said(), PRICE_LINE); assert.equal(notice(p), NO_SHAKER);
});

test("prices_changed with the shakers still there, or gone without gifts_out: as today", async () => {
  const same = await order({ quote: [ONE, ONE], place: [PRICES_CHANGED], state: [STATE(FIRST)] });
  await same.send();
  assert.equal(same.said(), PRICE_LINE); assert.equal(notice(same), "");
  const bare = offer(NOW, []);
  const gone = await order({ quote: [ONE, quoteOf(bare)], place: [PRICES_CHANGED], state: [STATE(bare)] });
  await gone.send();
  assert.equal(gone.said(), BUNDLE_LINE); assert.equal(notice(gone), "");
});

test("a changed price on a quote with gifts_out is still a difference: read state/ and ask for a review", async () => {
  const later = offer(LATER, []);
  const p = page({ quote: [quoteOut(later), quoteOut(later)], state: [STATE(later)] });
  await p.settle();
  assert.deepEqual(p.calls, ["quote", "state", "quote"]); assert.equal(p.said(), BUNDLE_LINE); assert.equal(notice(p), NO_SHAKER);
});

test("a card whose bundle has no gifts is on sale, not sold out, and names no shaker", () => {
  const out = section({ bundles: offer(NOW, []) });
  assert.equal((out.match(/<span>Buy Now<\/span>/g) ?? []).length, 3);
  assert.doesNotMatch(out, /Sold Out/i);
  noGiftShown(out);
});

test("other campaigns ignore gifts_out", async () => {
  const p = page({ quote: [quoteOf(FIRST)] }, { "JAN-A": 1 }, VIEW_YEAR_END);
  await p.settle();
  const q = page({ quote: [quoteOut(FIRST)] }, { "JAN-A": 1 }, VIEW_YEAR_END);
  await q.settle();
  assert.equal(q.lines(), p.lines()); assert.equal(notice(q), ""); assert.equal(q.said(), ""); assert.deepEqual(q.calls, ["quote"]);
});

/* ---- nothing served says what comes later ---- */
function files(dir: string): string[] {
  return readdirSync(path.join(APP, dir)).flatMap((n) => { const f = `${dir}/${n}`; return statSync(path.join(APP, f)).isDirectory() ? files(f) : /\.(ts|js|mjs|css|json|html|svg|txt)$/.test(n) ? [f] : []; });
}
test("no served file, page source or mock carries the later offer of this sale: no later price anywhere; the second part's date only where the parts are defined", () => {
  const prices = /\b1,?332\b|\b133200\b|\b1,?506\b|\b150600\b/;
  const date = /2027-01-14|Jan(uary|\.)? 14\b/i;
  /* third-party minified libraries are full of unrelated numbers */
  /* and an SVG's path coordinates are numbers, not words */
  const text = (f: string) => (f.endsWith(".svg") ? read(f).replace(/\s(d|viewBox|points|transform|x[12]?|y[12]?|c[xy]|r|offset)="[^"]*"/g, "") : read(f));
  const parts = "src/views/sante/sale-1212.ts";
  const all = [...files("public"), ...files("src"), ...files("dev")].filter((n) => !/\.min\.m?js$/.test(n));
  assert.ok(all.includes(parts));
  for (const f of all) {
    assert.doesNotMatch(text(f), prices, f);
    if (f !== parts) assert.doesNotMatch(text(f), date, f);
  }
  const source = read(parts), from = source.indexOf("/* THE JANUARY SALE'S TWO DATED PARTS"), to = source.indexOf("/** The January Stock-Up Sale (parent task");
  assert.ok(from > 0 && to > from);
  assert.doesNotMatch(source.slice(0, from) + source.slice(to), date);
  assert.doesNotMatch(JSON.stringify(VIEW_JANUARY), /70|lowest|last chance|biggest|14/i);
  assert.doesNotMatch(section(), /70%|1,332|1,506|1,680|January 14/);
});

/* ---- the two dated parts (JANUARY-SALE-DATES-BY-PART): the server's server_now says which one the page shows ---- */
const SWITCH = "2027-01-14T00:00:00+08:00", END = "2027-02-01T00:00:00+08:00";
const dataOf = (out: string) => JSON.parse(out.match(/id="s12-data">([^]*?)<\/script>/)![1]!) as { ends_at: string; server_now: string; live: unknown };
const digits = (out: string) => [...out.matchAll(/data-s12-[dhms]>(\d+)</g)].map((m) => Number(m[1]));
const drawn = (now: string, over: Record<string, unknown> = {}) => { const s = state({ server_now: now, ...over }); return saleSection(s, new Date(now), "idem", VIEW_JANUARY).value; };

for (const [title, now, range, spoken, banner, ends, left] of [
  ["part 1", "2027-01-05T10:00:00+08:00", "January 1–13, 2027", "January 1 to 13, 2027", "hero-banner-2000x667", SWITCH, [8, 14, 0, 0]],
  ["part 1's last second", "2027-01-13T23:59:59+08:00", "January 1–13, 2027", "January 1 to 13, 2027", "hero-banner-2000x667", SWITCH, [0, 0, 0, 1]],
  ["part 2's first instant", "2027-01-14T00:00:00+08:00", "January 14–31, 2027", "January 14 to 31, 2027", "hero-banner-b-2000x667", END, [18, 0, 0, 0]],
  ["part 1, the server's time in UTC", "2027-01-13T15:59:59Z", "January 1–13, 2027", "January 1 to 13, 2027", "hero-banner-2000x667", SWITCH, [0, 0, 0, 1]],
  ["part 2, the server's time in UTC", "2027-01-13T16:00:00Z", "January 14–31, 2027", "January 14 to 31, 2027", "hero-banner-b-2000x667", END, [18, 0, 0, 0]],
] as const) {
  test(`${title}: every date, the picture and the countdown's end`, () => {
    const out = drawn(now);
    assert.ok(out.includes(`<p>${range} Only</p>`), "count strip");
    assert.ok(out.includes(`<p>${range} Only · Until Supplies Last</p>`), "final line");
    assert.ok(out.includes(`alt="Santé January Stock-Up Sale, 60% OFF. ${range}."`), "picture's alt");
    assert.ok(out.includes(`class="s12-sr">January Stock-Up Sale: 60% off Santé Barley bundles, ${spoken}</h2>`), "heading");
    assert.match(out, new RegExp(`src="[^"]*sale-january/${banner}\\.webp\\?v=[0-9a-f]{8}"`));
    assert.equal(dataOf(out).ends_at, ends); assert.equal(dataOf(out).server_now, now);
    assert.deepEqual(digits(out), left);
    assert.match(JSON.stringify(dataOf(out).live), new RegExp(range));
  });
}

test("the part is the server's time, not the percent", () => {
  assert.match(drawn("2027-01-05T10:00:00+08:00", { bundles: offer(LATER, []) }), /January 1–13, 2027 Only/);
  assert.match(drawn("2027-01-20T10:00:00+08:00"), /January 14–31, 2027 Only/);
});

test("part 1 says nothing about a later part: the instant appears only as the countdown's end", () => {
  for (const out of [drawn("2027-01-05T10:00:00+08:00"), drawn("2026-12-31T23:59:59+08:00", { state: "before" })]) {
    assert.equal(dataOf(out).ends_at, SWITCH); assert.equal(out.split("2027-01-14").length, 2);
    assert.doesNotMatch(out.replace(SWITCH, ""), /2027-01-14|2027-02|Jan(uary|\.)? 14\b|14 ?(–|-|to) ?31|1 ?(–|-|to) ?31|banner-b|70%|1,332|1,506|1,680/i);
    assert.match(out, /January 1–13, 2027/);
  }
});

test("the other campaigns keep the server's end and their own texts at any time", () => {
  for (const v of [VIEW_1212, VIEW_XMAS, VIEW_YEAR_END]) {
    const out = section({ server_now: "2027-01-05T10:00:00+08:00" }, v);
    assert.equal(dataOf(out).ends_at, END, v.title); assert.doesNotMatch(out, /January 1|sale-january/);
  }
});

const LAST = "2027-01-13T23:59:59+08:00";
const open = async (replies: Record<string, Reply[]>, saved: Record<string, number> = { "JAN-A": 1 }, session = new Map<string, string>()) => {
  const p = page(replies, saved, VIEW_JANUARY, session, { now: LAST });
  await p.settle();
  return { ...p, session, zero: async () => { p.pass(1000); await p.settle(); } };
};
const FLAG = `${VIEW_JANUARY.storageKey}_review`;

test("a page left open reaches zero on January 14: one reload, never \"ended\", and with a cart the review line after it; the cart is kept", async () => {
  const p = await open({ quote: [quoteOf(FIRST)] });
  assert.equal(p.reloads.length, 0);
  await p.zero(); await p.zero();
  assert.equal(p.reloads.length, 1); assert.doesNotMatch(p.said(), /ended/i); assert.equal(p.cart(), JSON.stringify({ "JAN-A": 1 }));
  assert.equal(p.session.get(FLAG), "1");
  const next = page({ quote: [quoteOf(offer(LATER, []))], state: [] }, { "JAN-A": 1 }, VIEW_JANUARY, p.session, { now: SWITCH });
  assert.equal(next.said(), BUNDLE_LINE);
});

test("zero with an empty cart: the reload, and no review line after it", async () => {
  const p = await open({}, {});
  await p.zero();
  assert.equal(p.reloads.length, 1); assert.equal(p.session.has(FLAG), false);
});

const held = (reply: Reply): { reply: Reply; answer: () => void } => { let answer = (): void => {}; const wait = new Promise<void>((r) => { answer = r; }); return { reply: { ...reply, wait }, answer }; };
const submitted = async (reply: Reply) => {
  const h = held(reply);
  const p = await open({ quote: [quoteOf(FIRST)], place: [h.reply] });
  p.fill(); p.proceed.fire("click"); p.form.fire("submit");
  await p.zero(); await p.zero();
  assert.equal(p.reloads.length, 0, "not under an order being placed");
  h.answer(); await p.settle();
  return p;
};

test("no reload while an order is being placed; it follows a lost answer", async () => {
  const p = await submitted({ status: 503, body: {} });
  p.pass(1000);
  assert.equal(p.reloads.length, 1); assert.equal(p.session.get(FLAG), "1");
});

test("no reload on the way to payment; a page restored from the payment page reloads", async () => {
  const p = await submitted({ status: 200, body: PLACED });
  await p.zero(); await p.zero();
  assert.deepEqual(p.assigned, [PLACED.invoice_url]); assert.equal(p.reloads.length, 0);
  p.pageshow(false); assert.equal(p.reloads.length, 0);
  p.pageshow(true);
  assert.equal(p.reloads.length, 1); assert.equal(p.session.has(FLAG), false, "the cart is empty");
});

test("the server's answer about an earlier order stands; the reload waits until the cart changes", async () => {
  const p = await submitted(earlierReply("paid"));
  await p.zero();
  assert.equal(p.reloads.length, 0);
  p.adds[0]!.fire("click"); p.pass(1000);
  assert.equal(p.reloads.length, 1);
});

test("a state/ answer at or past the page's end is a stale page: the full reload, not a redraw", async () => {
  for (const now of [SWITCH, "2027-01-13T16:00:05Z"]) {
    const later = offer(LATER, []), session = new Map<string, string>();
    const p = page({ quote: [quoteOf(later)], state: [{ status: 200, body: BODY({ bundles: later, server_now: now }) }] }, { "JAN-A": 1 }, VIEW_JANUARY, session);
    await p.settle();
    assert.equal(p.reloads.length, 1, now); assert.equal(session.get(FLAG), "1"); assert.deepEqual(p.calls, ["quote", "state"]);
    assert.equal(p.get('[data-s12-price="JAN-A"]').textContent, "", "nothing redrawn");
  }
});

/* a Place Order still unanswered, the buyer goes back and changes the cart, and the new quote's state/ answer is from after the page's end */
const staleWhilePlacing = async (reply: Reply) => {
  const h = held(reply), later = offer(LATER, []), session = new Map<string, string>();
  const p = page({ quote: [quoteOf(FIRST), quoteOf(later, { "JAN-A": 2 })], place: [h.reply], state: [{ status: 200, body: BODY({ bundles: later, server_now: SWITCH }) }] }, { "JAN-A": 1 }, VIEW_JANUARY, session);
  await p.settle();
  p.fill(); p.proceed.fire("click"); p.form.fire("submit");
  p.get("[data-s12-back]").fire("click"); p.adds[0]!.fire("click"); await p.settle();
  p.pass(1000); await p.settle();
  assert.deepEqual(p.calls, ["quote", "place", "quote", "state"]);
  assert.equal(p.reloads.length, 0, "not under an order being placed"); assert.equal(p.proceed.disabled, true); assert.equal(session.get(FLAG), "1");
  p.get("[data-s12-close]").fire("click"); p.pass(1000);
  assert.equal(p.reloads.length, 0, "closing the drawer does not release an order being placed");
  h.answer(); await p.settle();
  return p;
};

test("a stale state/ answer while an order is being placed: no reload, then on to payment", async () => {
  const p = await staleWhilePlacing({ status: 200, body: PLACED });
  p.pass(1000); p.get("[data-s12-close]").fire("click"); p.pass(1000);
  assert.deepEqual(p.assigned, [PLACED.invoice_url]); assert.equal(p.reloads.length, 0, "nor on the way to payment");
});

test("a stale state/ answer while an order is being placed: the reload follows a failed placement", async () => {
  const p = await staleWhilePlacing({ status: 503, body: {} });
  p.pass(1000);
  assert.equal(p.reloads.length, 1); assert.equal(p.proceed.disabled, true);
});

test("closing the drawer releases a reload that waits on the earlier-order message", async () => {
  const p = await submitted(earlierReply("paid"));
  await p.zero();
  assert.equal(p.reloads.length, 0);
  p.get("[data-s12-close]").fire("click"); p.pass(1000);
  assert.equal(p.reloads.length, 1);
});

test("a second zero within 15 seconds is delayed, not dropped: one reload, 15 seconds later", async () => {
  const p = await open({ quote: [quoteOf(FIRST)] }, { "JAN-A": 1 }, new Map([["no_s12_reload", String(Date.now())]]));
  p.pass(1000);
  assert.equal(p.reloads.length, 0); assert.ok(p.waits.includes(15000)); assert.ok(!p.waits.includes(1200));
  await p.settle(); p.pass(1000); await p.settle();
  assert.equal(p.reloads.length, 1); assert.equal(p.waits.filter((w) => w === 15000).length, 1);
});

test("an older campaign: its countdown reloads at zero even under an order being placed, and a second zero within 15 seconds is still dropped", async () => {
  const before = "2027-01-31T23:59:59+08:00"; /* a second before this fixture's ends_at */
  const h = held({ status: 200, body: PLACED });
  const p = page({ quote: [quoteOf(FIRST)], place: [h.reply] }, { "JAN-A": 1 }, VIEW_YEAR_END, new Map(), { now: before });
  await p.settle();
  p.fill(); p.proceed.fire("click"); p.form.fire("submit");
  p.pass(1000); await p.settle();
  assert.equal(p.placed.length, 1); assert.deepEqual(p.assigned, []); assert.equal(p.reloads.length, 1);
  const again = page({ quote: [quoteOf(FIRST)] }, { "JAN-A": 1 }, VIEW_YEAR_END, new Map([["no_s12_reload", String(Date.now())]]), { now: before });
  await again.settle(); again.pass(1000); await again.settle();
  assert.equal(again.reloads.length, 0);
});
