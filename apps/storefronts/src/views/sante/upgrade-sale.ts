/* The Santé Business Upgrade Sale page, /funnel/upgrade-sale/ (ClickUp z8uq9mnkt3, parent z8uq9mnkrt).

   Copy: the CMO's "Santé Business Upgrade Sale: sales page copy", used as written (no qualifiers, no income lines, no health words), with the small
   line under the packages as the BILLING Supervisor gave it. The sale and its end instant come from the API (pack.sale, pack.packages); nothing
   here knows a date or a price. Built in the pack landing page's chrome (top bar, footer, house look). The page's own sheet and script are
   css/upgrade-sale.css and js/upgrade-sale.js (the policy allows no inline script). */
import { html, Markup } from "../../lib/html.ts";
import { asset } from "../../lib/assets.ts";
import { upgradeSaleShareHead } from "../../lib/seo.ts";
import { salePackages, type Pack, type PackPackage } from "../../lib/django.ts";
import { CHECKOUT_PATH, LANDING_PATH, packDocument, pesos, type PackCtx } from "./pack-page.ts";
import { BEST_BEFORE, CANISTER, CANISTER_ALT, CANISTER_SHARE_IMAGE, WHILE_SUPPLIES, canisterImage } from "./pack-offer.ts";

export const UPGRADE_SALE_PATH = "/funnel/upgrade-sale/";

export const ENDED_TEXT = "The Santé Business Upgrade Sale has ended. Thank you!";
export const SALE_CTA = "BECOME A SANTÉ MEMBER NOW";
export const HOW_CTA = "CHOOSE MY MEMBERSHIP PACKAGE";
export const PACKAGES_ID = "membership-packages";

/* Coach Ed's calculator inputs (SRP, the margins) and his default sliders, 2026-12-02. */
export const SRP_BOX = 740;
export const SRP_CANISTER = 2800;
export const CALC_DEFAULT = { boxes: 10, canisters: 5 };

/** The calculator's formulas, as Coach Ed wrote them; js/upgrade-sale.js does the same sums live. */
export function calcProfit(boxes: number, canisters: number): { sales: number; affiliate: number; member: number; extra: number; year: number } {
  const sales = boxes * SRP_BOX + canisters * SRP_CANISTER;
  const affiliate = sales * 0.2;
  const member = sales * 0.4;
  const extra = member - affiliate;
  return { sales, affiliate, member, extra, year: extra * 12 };
}

/** "₱21,400": whole pesos from a plain number. */
export function peso(n: number): string {
  return `\u20B1${Math.round(n).toLocaleString("en-US")}`;
}

/** "₱1,388": whole pesos, as the CMO's copy prints them. */
export function pesosWhole(centavos: number): string {
  return `₱${Math.floor(centavos / 100).toLocaleString("en-US")}`;
}

/** The package's name and picture, by code. The picture is Santé's own product shot; A shows one box. */
export const PACKAGE_COPY: Record<string, { name: string; what: string; img: string; alt: string }> = {
  sale_a: {
    name: "Package A", what: "3 boxes Santé Barley 10's", img: "upgrade-package-a",
    alt: "One box of Santé Barley Powder 10's, for the three boxes of Package A",
  },
  sale_b: {
    name: "Package B", what: "1 canister Santé Barley with Stevia", img: "upgrade-package-b",
    alt: "A 200g canister of Santé Barley Powder with Stevia",
  },
};

export function packageImage(code: string, sizes: string): Markup {
  const copy = PACKAGE_COPY[code];
  if (!copy) return html``;
  return html`<img src="${asset(`img/${copy.img}-640.webp`)}" srcset="${asset(`img/${copy.img}-640.webp`)} 640w, ${asset(`img/${copy.img}-960.webp`)} 960w" sizes="${sizes}" alt="${copy.alt}" width="640" height="640" loading="lazy">`;
}

/** The package picture, in its box. `size` is "sm" for the small checkout card and "md" for the order summary. */
export function packagePicture(code: string, sizes: string, size: "sm" | "md"): Markup {
  return html`<span class="us-pic us-pic-${size}">${packageImage(code, sizes)}</span>`;
}

/** The checkout link for a package. `extra` is the page's own attribution query (see attributionQuery), carried on unchanged. */
export function packageHref(code: string, extra = ""): string {
  return `${CHECKOUT_PATH}?package=${code}${extra}`;
}

/** The visit's own marketing parameters (utm_*, fbclid, gclid) as "&k=v" pairs, to carry from this page to the checkout links; nothing else is carried. */
export function attributionQuery(search: string): string {
  let out = "";
  try {
    for (const [k, v] of new URLSearchParams(search)) {
      if (/^(utm_[a-z0-9_]{1,40}|fbclid|gclid)$/i.test(k) && v.length > 0 && v.length <= 300) out += `&${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
    }
  } catch { /* an unreadable query carries nothing */ }
  return out;
}

/** Whole days, hours, minutes and seconds left to `endsAt` from `now` (never below zero). */
export function remaining(endsAt: string, now: Date): { d: number; h: number; m: number; s: number } {
  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now.getTime()) / 1000));
  return { d: Math.floor(left / 86400), h: Math.floor((left % 86400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60 };
}

const two = (n: number): string => String(n).padStart(2, "0");

const ICONS: Record<string, string> = {
  truck: '<path d="M3 7h10v9H3zM13 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.5"/>',
  infinity: '<path d="M7.5 8.5c-2.5 0-4 1.6-4 3.5s1.5 3.5 4 3.5c3.5 0 5-7 9-7 2.5 0 4 1.6 4 3.5s-1.5 3.5-4 3.5c-4 0-5.5-7-9-7z"/>',
  percent: '<path d="M18 6 6 18"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10.5h18M7 15h4"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  cart: '<path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  trend: '<path d="M4 17l5-5 4 3.5L20 8M15 8h5v5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  box: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
};

function icon(name: string, cls = "us-ico"): Markup {
  return new Markup(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] ?? ""}</svg>`);
}

function countdown(endsAt: string, now: Date): Markup {
  const r = remaining(endsAt, now);
  return html`
    <div class="us-count-box" role="group" aria-labelledby="us-h-count">
      <span class="us-count-pill" id="us-h-count">${icon("calendar", "us-ico us-ico-sm")}OFFER ENDS IN</span>
      <div class="us-count" data-us-ends="${endsAt}" role="timer" aria-label="Time left in the sale">
        <div class="us-count-cell"><b data-us-d>${two(r.d)}</b><span>Days</span></div>
        <div class="us-count-cell"><b data-us-h>${two(r.h)}</b><span>Hours</span></div>
        <div class="us-count-cell"><b data-us-m>${two(r.m)}</b><span>Min</span></div>
        <div class="us-count-cell"><b data-us-s>${two(r.s)}</b><span>Sec</span></div>
      </div>
      <p class="us-count-label">December 31, 2026, 11:59 PM Philippine Time</p>
    </div>`;
}

/** Coach Ed's supplied hero photograph (Santé Barley 10's box and canister with Stevia), trimmed of its outer white margin only (crop box x40 y42 w1472 h982 of the 1536x1024 original), never otherwise edited. */
export const HERO_ALT = "Santé Barley Powder 10's box and Santé Barley canister with Stevia, with fresh barley leaves and a bowl of barley powder";
function heroImage(): Markup {
  return html`<img class="us-hero-img" src="${asset("img/sante-membership-hero-960.webp")}" srcset="${asset("img/sante-membership-hero-960.webp")} 960w, ${asset("img/sante-membership-hero-1536.webp")} 1472w" sizes="(min-width: 64rem) 38rem, 92vw" alt="${HERO_ALT}" width="1472" height="982" loading="eager" fetchpriority="high" decoding="async">`;
}

function lazyImage(code: string, sizes: string, alt: string): Markup {
  const copy = PACKAGE_COPY[code];
  if (!copy) return html``;
  return html`<img src="${asset(`img/${copy.img}-640.webp`)}" srcset="${asset(`img/${copy.img}-640.webp`)} 640w, ${asset(`img/${copy.img}-960.webp`)} 960w" sizes="${sizes}" alt="${alt}" width="640" height="640" loading="lazy" decoding="async">`;
}

const BENEFITS = ["Lifetime Santé Membership", "Lifetime 40% Product Discount", "Free Shipping Nationwide"];

function card(p: PackPackage, buy: boolean, extra: string): Markup {
  const copy = PACKAGE_COPY[p.code];
  if (!copy) return html``;
  const isA = p.code === "sale_a";
  const save = p.retail_centavos !== null && p.retail_centavos > p.price_centavos ? p.retail_centavos - p.price_centavos : 0;
  const letter = isA ? "A" : "B";
  const pic = isA
    ? html`<div class="us-pkg-pic us-pkg-pic-a">${["us-b1", "us-b2", "us-b3"].map((k) => html`<span class="us-box ${k}">${lazyImage(p.code, "(min-width: 48rem) 11rem, 30vw", "")}</span>`)}<span class="sr-only">${copy.alt}</span></div>`
    : html`<div class="us-pkg-pic">${lazyImage(p.code, "(min-width: 48rem) 15rem, 45vw", copy.alt)}</div>`;
  return html`
    <article class="us-pkg${isA ? "" : " us-pkg-best"}" data-package="${p.code}">
      ${isA ? "" : html`<span class="us-best">BEST VALUE</span>`}
      <h3 class="us-pkg-tag">Membership Package ${letter}</h3>
      <div class="us-pkg-body">
        ${pic}
        <div class="us-pkg-info">
          <p class="us-pkg-what">${isA ? "3 Boxes of Santé Barley 10's" : "1 Canister of Santé Barley with Stevia (200g)"}</p>
          ${p.retail_centavos !== null ? html`<p class="us-retail">Retail Value: <s>${pesosWhole(p.retail_centavos)}</s></p>` : html`<p class="us-retail"></p>`}
          <p class="us-promo"><span>Promotional Price:</span> <strong>${pesosWhole(p.price_centavos)}</strong></p>
          ${save > 0 ? html`<p class="us-save">YOU SAVE ${pesosWhole(save)}</p>` : html`<p class="us-save us-save-none"></p>`}
        </div>
      </div>
      <ul class="us-checks">${BENEFITS.map((b) => html`<li>${icon("check", "us-ico us-ico-sm")}<span>${b}</span></li>`)}</ul>
      ${buy ? html`<a class="us-btn" href="${packageHref(p.code, extra)}" data-us-buy="${p.code}" data-us-watch>GET PACKAGE ${letter}</a>` : html`<span class="us-btn-gap"></span>`}
    </article>`;
}

function endedBlock(pack: Pack): Markup {
  return html`
    <section class="us-ended" data-us-state="ended">
      <h2>${ENDED_TEXT}</h2>
      <a class="us-btn us-btn-inline" href="${LANDING_PATH}">See the Membership Pack, ${pesos(pack.price_centavos)}</a>
    </section>`;
}

function profitBars(): Markup {
  const row = (name: string, srp: number, code: string): Markup => html`
      <article class="us-pc">
        <div class="us-pc-head"><span class="us-pc-img">${lazyImage(code, "4.5rem", "")}</span><div><h3>${name}</h3><p class="us-pc-srp">SRP: ${peso(srp)}</p></div></div>
        <div class="us-bar-row"><span class="us-bar-name">TWC Affiliate (20%)</span><span class="us-bar-track"><span class="us-bar us-bar-aff"></span></span><strong class="us-bar-val">${peso(srp * 0.2)}</strong></div>
        <div class="us-bar-row"><span class="us-bar-name">Santé Member (40%)</span><span class="us-bar-track"><span class="us-bar us-bar-mem"></span></span><strong class="us-bar-val">${peso(srp * 0.4)}</strong></div>
      </article>`;
  return html`
  <section class="us-section us-profit" aria-labelledby="us-h-compare">
    <div class="us-profit-intro">
      <h2 class="us-h2" id="us-h-compare">Same Effort. Same Sale. Bigger Retail Profit.</h2>
      <p class="us-lead">See how much more you could earn as a Santé Member.</p>
    </div>
    ${row("Santé Barley 10's", SRP_BOX, "sale_a")}
    ${row("Santé Barley Canister", SRP_CANISTER, "sale_b")}
    <div class="us-profit-foot">
      <p class="us-tagline">Same products. Twice the potential gross retail profit.</p>
      <p class="us-profit-sell">Make every retail sale count with your 40% lifetime product discount.</p>
      <p class="us-disc">Gross profit examples are based on resale at SRP, before selling expenses.</p>
    </div>
  </section>`;
}

const BENEFIT_GRID: [string, string, string][] = [
  ["percent", "Lifetime 40% Discount", "Enjoy member pricing on eligible Santé products."],
  ["infinity", "Lifetime Membership", "Become a Santé Member with a one-time package purchase."],
  ["calendar", "No Monthly Quotas", "Purchase products whenever you need them."],
  ["ban", "No Renewal Fees", "No annual membership renewal payments."],
  ["trend", "Higher Retail Profit Potential", "Increase your potential gross retail margin from 20% to 40% when selling at SRP."],
  ["truck", "Free Shipping Nationwide", "Your promotional membership package is delivered at no additional shipping cost."],
];

function benefits(): Markup {
  return html`
  <section class="us-section us-benefits" aria-labelledby="us-h-benefits">
    <h2 class="us-h2" id="us-h-benefits">One-Time Purchase. Lifetime Benefits.</h2>
    <p class="us-lead us-lead-sm">Enjoy lifetime benefits with no renewal fees or monthly purchase quotas.</p>
    <ul class="us-grid6">${BENEFIT_GRID.map(([i, t, d]) => html`<li class="us-ben">${icon(i, "us-ico us-ico-lg")}<h3>${t}</h3><p>${d}</p></li>`)}</ul>
  </section>`;
}

function calculator(buy: boolean): Markup {
  const r = calcProfit(CALC_DEFAULT.boxes, CALC_DEFAULT.canisters);
  const input = (id: string, label: string, max: number, def: number): Markup => html`
        <div class="us-field">
          <label for="${id}-n">${label}</label>
          <div class="us-field-row">
            <input type="range" id="${id}-r" min="0" max="${max}" step="1" value="${def}" data-us-range="${id}" aria-label="${label} slider">
            <input type="number" id="${id}-n" class="us-num" min="0" max="${max}" step="1" value="${def}" inputmode="numeric" data-us-num="${id}">
          </div>
        </div>`;
  return html`
  <section class="us-calc" aria-labelledby="us-h-calc" data-us-calc>
    <h2 class="us-h2" id="us-h-calc">How Much More Could You Earn?</h2>
    <p class="us-lead">Calculate your potential monthly retail profit as a Santé Member.</p>
    <div class="us-calc-box">
      <div class="us-calc-in">
        ${input("us-box", "Barley 10's sold per month", 100, CALC_DEFAULT.boxes)}
        ${input("us-can", "Canisters sold per month", 50, CALC_DEFAULT.canisters)}
      </div>
      <div class="us-calc-out" role="group" aria-label="Your potential retail profit" aria-live="polite" aria-atomic="true">
        <p class="us-calc-sales">Total Retail Sales: <strong data-us-out="sales">${peso(r.sales)}</strong></p>
        <div class="us-two">
          <div class="us-res"><span>As a TWC Affiliate (20%)</span><strong data-us-out="aff">${peso(r.affiliate)}</strong><small>Monthly gross profit</small></div>
          <div class="us-res us-res-mem"><span>As a Santé Member (40%)</span><strong data-us-out="mem">${peso(r.member)}</strong><small>Monthly gross profit</small></div>
        </div>
        <div class="us-extra"><span>Additional potential monthly gross profit</span><strong data-us-out="extra">+${peso(r.extra)}</strong>
          <small>Additional Annual Gross Profit: ${peso(r.year)}</small><span class="sr-only" data-us-out="year">${peso(r.year)} a year</span></div>
      </div>
    </div>
    ${buy ? html`<div class="us-cta"><a class="us-btn" href="#${PACKAGES_ID}" data-us-watch>UPGRADE MY MEMBERSHIP</a></div>` : ""}
    <p class="us-disc">Illustrative calculation based on resale at full SRP, before selling expenses. Actual sales and earnings vary. Earnings are not guaranteed.</p>
  </section>`;
}

const STEPS: [string, string][] = [
  ["Choose Your Membership Package", "Select Package A or Package B. Both include the same lifetime membership benefits."],
  ["Complete Your Payment", "Pay through our secure online checkout."],
  ["Get Your Santé Membership", "Once your payment is verified, our team will register your Santé membership so you can start enjoying your lifetime benefits."],
];

function howItWorks(buy: boolean, steps: [string, string][] = STEPS): Markup {
  return html`
  <section class="us-how" aria-labelledby="us-h-how">
    <h2 class="us-h2" id="us-h-how">Become a Santé Member in 3 Easy Steps</h2>
    <ol class="us-steps">${steps.map(([t, d], n) => html`<li class="us-step"><span class="us-step-n" aria-hidden="true">${String(n + 1)}</span><div class="us-step-txt"><h3>${t}</h3><p>${d}</p></div></li>`)}</ol>
    ${buy ? html`<a class="us-btn us-how-cta" href="#${PACKAGES_ID}" data-us-watch data-us-how-cta>${HOW_CTA}</a>` : ""}
  </section>`;
}

export const FAQ: [string, string][] = [
  ["Do I need to pay a separate membership fee?", "No. Simply purchase either of the two membership packages. Your Santé membership registration is included."],
  ["Is there a monthly quota or maintenance purchase?", "No. You can purchase products whenever you need them, without a monthly purchase quota."],
  ["Do I need to renew my membership every year?", "No. Santé membership has no annual renewal fee."],
  ["What is the difference between Package A and Package B?", "The products included and the package price are different. Both packages provide the same Santé membership benefits."],
  ["Can I purchase this if I am already a Santé Member?", "This membership upgrade campaign is intended for TWC affiliates who are not yet Santé Members."],
  ["Is Santé membership the same as TWC Pro?", "No. Santé membership provides Santé member pricing and benefits. TWC Pro is a separate subscription with its own benefits and exclusive promotions."],
  ["Is shipping really free?", "Yes. Free nationwide shipping is included for both promotional membership packages."],
  ["When does the promotion end?", "December 31, 2026, at 11:59 PM Philippine Time, or earlier if promotional stocks run out."],
];

function faq(entries: [string, string][] = FAQ): Markup {
  return html`
  <section class="us-section" aria-labelledby="us-h-faq">
    <h2 class="us-h2" id="us-h-faq">Frequently Asked Questions</h2>
    <div class="us-faq">${entries.map(([q, a], i) => html`<details class="us-q"${i === 0 ? " open" : ""}><summary>${q}</summary><p>${a}</p></details>`)}</div>
  </section>`;
}

/* ---- from January 1, 2027: one offer card for whatever the pack is now (ClickUp z8uq9mywgt) ------------------------------- */

/** Whether the page shows the one offer card: the server says what the pack is (`contents`) and the December sale is over, or the pack is
    already the canister. An older API sends no `contents`: the page then stays as the sale's (open, or ended). */
export function upgradeOffer(pack: Pick<Pack, "packages" | "sale" | "contents">): boolean {
  return pack.contents === "canister_shaker" || (pack.contents !== undefined && salePackages(pack).length === 0);
}

export const OFFER_TITLE = "Santé Business Upgrade";
export const OFFER_CTA = "GET MY MEMBERSHIP PACKAGE";

const OFFER_STEPS: [string, string][] = [
  ["Check Your Membership Package", "See what is included, then continue to checkout. It comes with the lifetime membership benefits."],
  STEPS[1]!,
  STEPS[2]!,
];

export function offerFaq(canister: boolean): [string, string][] {
  const contents = canister
    ? `${CANISTER} and a free shaker, while supplies last. ${BEST_BEFORE}.`
    : "2 boxes of Santé Barley 10's with Stevia, 20 sachets in total.";
  return [
    ["Do I need to pay a separate membership fee?", "No. Simply purchase the membership package. Your Santé membership registration is included."],
    FAQ[1]!,
    FAQ[2]!,
    ["What is in the membership package?", contents],
    FAQ[4]!,
    FAQ[5]!,
    ["Is shipping really free?", "Yes. Free nationwide shipping is included with the membership package."],
    ...(canister ? [["How long is this offer available?", `${WHILE_SUPPLIES}.`] as [string, string]] : []),
  ];
}

const BOXES_ALT = "Two boxes and three sachets of Santé Barley Powder with a glass of barley drink, in front of New Zealand mountains.";

function boxesImage(sizes: string, attrs: Markup): Markup {
  return html`<img class="us-hero-img" src="${asset("img/order-summary-pack-640.webp")}" srcset="${asset("img/order-summary-pack-640.webp")} 640w, ${asset("img/order-summary-pack-960.webp")} 960w" sizes="${sizes}" alt="${BOXES_ALT}" width="640" height="424"${attrs}>`;
}

function offerContent(c: PackCtx, pack: Pack, search: string): Markup {
  const canister = pack.contents === "canister_shaker";
  const buy = c.cta;
  const price = pesosWhole(pack.price_centavos);
  const retail = pack.packages?.find((p) => p.code === "regular")?.retail_centavos ?? null;
  const save = retail !== null && retail > pack.price_centavos ? retail - pack.price_centavos : 0;
  const href = `${CHECKOUT_PATH}?funnel=upgrade_sale${attributionQuery(search)}`;
  const goPackage = html`href="#${PACKAGES_ID}"`;
  return html`
<div id="us-page" data-us-state="offer"><div class="us-wrap">
  <header class="us-hero">
    <div class="us-hero-copy">
      <p class="us-pre">FOR TWC AFFILIATES</p>
      <p class="us-campaign">${OFFER_TITLE}</p>
      <h1 class="us-h1"><span class="us-h1-top">Same Products. Same Customers.</span> <span class="us-h1-big">DOUBLE YOUR RETAIL PROFIT!<svg class="us-brush" viewBox="0 0 320 24" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M4 15C42 6 96 4 150 8c58 4 112 1 166-3-40 5-88 9-142 11-56 2-110 2-166 6 30-3 72-5 108-6" fill="#ffc400"/></svg></span></h1>
      <p class="us-sub">Why settle for 20% when you can unlock a 40% gross retail margin by becoming a Santé Member?</p>
      <div class="us-vs">
        <div class="us-vs-card"><span>TWC Affiliate</span><strong>20%</strong><small>Retail Margin</small></div>
        ${icon("arrow", "us-vs-arrow")}
        <div class="us-vs-card us-vs-mem"><span>Santé Member</span><strong>40%</strong><small>Retail Margin</small></div>
      </div>
      <ul class="us-pills">
        <li>${icon("check", "us-ico us-ico-sm")}One-Time Purchase</li>
        <li>${icon("infinity", "us-ico us-ico-sm")}Lifetime Membership</li>
        <li>${icon("calendar", "us-ico us-ico-sm")}No Monthly Quotas</li>
        <li>${icon("ban", "us-ico us-ico-sm")}No Renewal Fees</li>
      </ul>
      <div class="us-cta-wrap">
        ${buy ? html`<a class="us-btn us-btn-hero" ${goPackage} data-us-watch data-us-hero-cta>${SALE_CTA}${icon("arrow", "us-ico us-btn-arrow")}</a>` : ""}
        <p class="us-from">${canister ? "1 Canister + FREE Shaker for" : "Only"} <strong>${price}</strong> &middot; Free Shipping Nationwide${canister ? html` &middot; ${WHILE_SUPPLIES}` : ""}</p>
      </div>
    </div>
    <div class="us-hero-side">
      <div class="us-hero-pic">${canister ? canisterImage("us-hero-img us-hero-can", "(min-width: 64rem) 26rem, 80vw", CANISTER_ALT, html` loading="eager" fetchpriority="high" decoding="async"`) : boxesImage("(min-width: 64rem) 38rem, 92vw", html` loading="eager" fetchpriority="high" decoding="async"`)}</div>
    </div>
  </header>

  ${profitBars()}

  <section class="us-section" id="${PACKAGES_ID}" aria-labelledby="us-h-packages">
    <h2 class="us-h2" id="us-h-packages">Your Santé Membership Package</h2>
    <p class="us-lead">One-time purchase. Actual products. Lifetime membership benefits.</p>
    ${buy ? "" : html`<p class="us-unavailable" role="status">Membership Pack checkout is not available yet. Please check back soon.</p>`}
    <div class="us-cards us-cards-one">
      <article class="us-pkg" data-package="regular">
        <h3 class="us-pkg-tag">Membership Package</h3>
        <div class="us-pkg-body">
          <div class="us-pkg-pic ${canister ? "us-pkg-pic-pair" : "us-pkg-pic-boxes"}">${canister ? canisterImage("", "(min-width: 48rem) 15rem, 45vw", CANISTER_ALT, html` loading="lazy" decoding="async"`) : boxesImage("(min-width: 48rem) 15rem, 45vw", html` loading="lazy" decoding="async"`)}</div>
          <div class="us-pkg-info">
            <p class="us-pkg-what">${canister ? "1 Canister of Santé Barley with Stevia (200g) + FREE Shaker" : "2 Boxes of Santé Barley 10's with Stevia (20 sachets)"}</p>
            ${retail !== null ? html`<p class="us-retail">Retail Value: <s>${pesosWhole(retail)}</s></p>` : html``}
            <p class="us-promo"><span>Price:</span> <strong>${price}</strong></p>
            ${save > 0 ? html`<p class="us-save">YOU SAVE ${pesosWhole(save)}</p>` : html``}
            ${canister ? html`<p class="us-retail">${WHILE_SUPPLIES} &middot; ${BEST_BEFORE}</p>` : html``}
          </div>
        </div>
        <ul class="us-checks">${BENEFITS.map((b) => html`<li>${icon("check", "us-ico us-ico-sm")}<span>${b}</span></li>`)}</ul>
        ${buy ? html`<a class="us-btn" href="${href}" data-us-buy="regular" data-us-watch>${OFFER_CTA}</a>` : html`<span class="us-btn-gap"></span>`}
      </article>
    </div>
    <p class="us-reassure">One-Time Purchase &middot; Secure Checkout &middot; Free Shipping Nationwide</p>
  </section>

  ${benefits()}

  <div class="us-duo">
    ${calculator(buy)}
    ${howItWorks(buy, OFFER_STEPS)}
  </div>

  ${faq(offerFaq(canister))}

  <section class="us-final us-final-offer" aria-labelledby="us-h-final">
    <div class="us-final-copy">
      <h2 id="us-h-final">Why Continue Earning 20% When You Can Earn More?</h2>
      <p>You're already promoting Santé products. Take the next step and unlock a lifetime 40% product discount.</p>
    </div>
    <div class="us-final-mid">
      <p class="us-final-start">Become a Santé Member for ${price}!</p>
      <p class="us-final-sub">One-Time Purchase &middot; Lifetime Membership${canister ? html` &middot; ${WHILE_SUPPLIES}` : ""}</p>
      ${buy ? html`<a class="us-btn" ${goPackage} data-us-watch>${SALE_CTA}${icon("arrow", "us-ico us-btn-arrow")}</a>` : ""}
    </div>
    <p class="us-final-re">Free Shipping Nationwide &middot; No Renewal Fees &middot; No Monthly Quotas</p>
  </section>
</div>
${buy ? html`<div class="us-sticky" data-us-sticky><div class="us-sticky-in"><span class="us-sticky-from">${canister ? "Canister + Shaker" : "Only"} <span class="us-nowrap">${price}</span></span><a class="us-sticky-btn" ${goPackage}>UPGRADE NOW</a></div></div>` : ""}
</div>`;
}

export function upgradeSaleContent(c: PackCtx, pack: Pack, now: Date = new Date(), search = ""): Markup {
  if (upgradeOffer(pack)) return offerContent(c, pack, search);
  const packages = salePackages(pack);
  const open = packages.length > 0 && pack.sale !== undefined;
  if (!open) {
    return html`
<div id="us-page"><div class="us-wrap">
  <header class="us-hero us-hero-ended">
    <p class="us-pre">FOR TWC AFFILIATES</p>
    <h1 class="us-h1">Santé Business Upgrade Sale</h1>
  </header>
  ${endedBlock(pack)}
</div></div>`;
  }
  const buy = c.cta;
  const extra = attributionQuery(search);
  const endsAt = pack.sale?.ends_at ?? "";
  const from = pesosWhole(Math.min(...packages.map((p) => p.price_centavos)));
  const goPackages = html`href="#${PACKAGES_ID}"`;
  return html`
<div id="us-page" data-us-state="open"><div class="us-wrap">
  <header class="us-hero">
    <div class="us-hero-copy">
      <p class="us-pre">FOR TWC AFFILIATES &middot; <span class="us-nowrap">DEC 1&ndash;31 ONLY</span></p>
      <p class="us-campaign">Santé Business Upgrade Sale</p>
      <h1 class="us-h1"><span class="us-h1-top">Same Products. Same Customers.</span> <span class="us-h1-big">DOUBLE YOUR RETAIL PROFIT!<svg class="us-brush" viewBox="0 0 320 24" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M4 15C42 6 96 4 150 8c58 4 112 1 166-3-40 5-88 9-142 11-56 2-110 2-166 6 30-3 72-5 108-6" fill="#ffc400"/></svg></span></h1>
      <p class="us-sub">Why settle for 20% when you can unlock a 40% gross retail margin by becoming a Santé Member?</p>
      <div class="us-vs">
        <div class="us-vs-card"><span>TWC Affiliate</span><strong>20%</strong><small>Retail Margin</small></div>
        ${icon("arrow", "us-vs-arrow")}
        <div class="us-vs-card us-vs-mem"><span>Santé Member</span><strong>40%</strong><small>Retail Margin</small></div>
      </div>
      <ul class="us-pills">
        <li>${icon("check", "us-ico us-ico-sm")}One-Time Purchase</li>
        <li>${icon("infinity", "us-ico us-ico-sm")}Lifetime Membership</li>
        <li>${icon("calendar", "us-ico us-ico-sm")}No Monthly Quotas</li>
        <li>${icon("ban", "us-ico us-ico-sm")}No Renewal Fees</li>
      </ul>
      <div class="us-cta-wrap">
        ${buy ? html`<a class="us-btn us-btn-hero" ${goPackages} data-us-watch data-us-hero-cta>${SALE_CTA}${icon("arrow", "us-ico us-btn-arrow")}</a>` : ""}
        <p class="us-from">Starting at <strong>${from}</strong> &middot; Free Shipping Nationwide</p>
      </div>
    </div>
    <div class="us-hero-side">
      <div class="us-hero-pic">${heroImage()}</div>
      ${countdown(endsAt, now)}
    </div>
  </header>

  ${profitBars()}

  <section class="us-section" id="${PACKAGES_ID}" aria-labelledby="us-h-packages">
    <h2 class="us-h2" id="us-h-packages">Choose Your Santé Membership Package</h2>
    <p class="us-lead">One-time purchase. Actual products. Lifetime membership benefits.</p>
    ${buy ? "" : html`<p class="us-unavailable" role="status">Membership Pack checkout is not available yet. Please check back soon.</p>`}
    <div class="us-cards">${packages.map((p) => card(p, buy, extra))}</div>
    <p class="us-reassure">One-Time Purchase &middot; Secure Checkout &middot; Free Shipping Nationwide</p>
    <p class="us-note">Both packages include the same Santé membership benefits. Choose the product you prefer.</p>
  </section>

  ${benefits()}

  <div class="us-duo">
    ${calculator(buy)}
    ${howItWorks(buy)}
  </div>

  ${faq()}

  <section class="us-final" aria-labelledby="us-h-final">
    <div class="us-final-copy">
      <h2 id="us-h-final">Why Continue Earning 20% When You Can Earn More?</h2>
      <p>You're already promoting Santé products. Take the next step and unlock a lifetime 40% product discount.</p>
    </div>
    <div class="us-final-mid">
      <p class="us-final-start">Start for as low as ${from}!</p>
      <p class="us-final-sub">One-Time Purchase &middot; Lifetime Membership</p>
      ${buy ? html`<a class="us-btn" ${goPackages} data-us-watch>${SALE_CTA}${icon("arrow", "us-ico us-btn-arrow")}</a>` : ""}
    </div>
    <p class="us-final-ends">${icon("calendar")}<span>SPECIAL OFFER ENDS</span><strong>DECEMBER 31</strong><b>11:59 PM Philippine Time</b></p>
    <p class="us-final-re">Free Shipping Nationwide &middot; No Renewal Fees &middot; No Monthly Quotas</p>
  </section>
</div>
${buy ? html`<div class="us-sticky" data-us-sticky><div class="us-sticky-in"><span class="us-sticky-from">Starting at <span class="us-nowrap">${from}</span></span><a class="us-sticky-btn" ${goPackages}>UPGRADE NOW</a></div></div>` : ""}
</div>`;
}

export function upgradeSaleDocument(c: PackCtx, pack: Pack, now: Date = new Date(), search = "", host = ""): Markup {
  const offer = upgradeOffer(pack);
  const title = offer ? OFFER_TITLE : "Santé Business Upgrade Sale";
  /* The sale's share image has December's price drawn in it: the offer page never carries it. */
  const share = !offer ? undefined : pack.contents === "canister_shaker" ? CANISTER_SHARE_IMAGE : "img/sante-share-1200x630.jpg";
  return packDocument(c, {
    title,
    content: upgradeSaleContent(c, pack, now, search),
    head: html`<link rel="stylesheet" href="${asset("css/upgrade-sale.css")}">${upgradeSaleShareHead(host, title, share)}`,
    scripts: ["js/upgrade-sale.js"],
    bodyClass: "us-light",
  });
}
