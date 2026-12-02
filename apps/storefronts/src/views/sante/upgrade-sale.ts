/* The Santé Business Upgrade Sale page, /funnel/upgrade-sale/ (ClickUp z8uq9mnkt3, parent z8uq9mnkrt).

   Copy: the CMO's "Santé Business Upgrade Sale: sales page copy", used as written (no qualifiers, no income lines, no health words), with the small
   line under the packages as the BILLING Supervisor gave it. The sale and its end instant come from the API (pack.sale, pack.packages); nothing
   here knows a date or a price. Built in the pack landing page's chrome (top bar, footer, house look). The page's own sheet and script are
   css/upgrade-sale.css and js/upgrade-sale.js (the policy allows no inline script). */
import { html, type Markup } from "../../lib/html.ts";
import { asset } from "../../lib/assets.ts";
import { salePackages, type Pack, type PackPackage } from "../../lib/django.ts";
import { PRIVACY_PATH, TERMS_SLUG } from "./pack-checkout.ts";
import { CHECKOUT_PATH, LANDING_PATH, packDocument, pesos, type PackCtx } from "./pack-page.ts";

export const UPGRADE_SALE_PATH = "/funnel/upgrade-sale/";

export const ENDED_TEXT = "The Santé Business Upgrade Sale has ended. Thank you!";
export const SALE_CTA = "Upgrade to Santé Membership now";
export const REGISTRATION_LINE =
  "Either package completes your upgrade. After your payment is verified, the store completes your Santé membership registration.";

/** "₱1,388": whole pesos, as the CMO's copy prints them. */
export function pesosWhole(centavos: number): string {
  return `₱${Math.floor(centavos / 100).toLocaleString("en-US")}`;
}

/** The package's name and picture, by code. The picture is Santé's own product shot; A shows one box with an "×3" label. */
export const PACKAGE_COPY: Record<string, { name: string; what: string; img: string; alt: string; times: boolean }> = {
  sale_a: {
    name: "Package A", what: "3 boxes Santé Barley 10's", img: "upgrade-package-a", times: true,
    alt: "One box of Santé Barley Powder 10's, shown with an ×3 label for the three boxes of Package A",
  },
  sale_b: {
    name: "Package B", what: "1 canister Santé Barley with Stevia", img: "upgrade-package-b", times: false,
    alt: "A 200g canister of Santé Barley Powder with Stevia",
  },
};

export function packageImage(code: string, sizes: string): Markup {
  const copy = PACKAGE_COPY[code];
  if (!copy) return html``;
  return html`<img src="${asset(`img/${copy.img}-640.webp`)}" srcset="${asset(`img/${copy.img}-640.webp`)} 640w, ${asset(`img/${copy.img}-960.webp`)} 960w" sizes="${sizes}" alt="${copy.alt}" width="640" height="640" loading="lazy">`;
}

/** The package picture with the "×3" badge where the package has one (Package A shows one box for three), top-left, clear of the box's printed line.
    `size` is "sm" for the small checkout card and "md" for the order summary. */
export function packagePicture(code: string, sizes: string, size: "sm" | "md"): Markup {
  const copy = PACKAGE_COPY[code];
  return html`<span class="us-pic us-pic-${size}">${packageImage(code, sizes)}${copy?.times ? html`<span class="us-x3" aria-hidden="true">&times;3</span>` : ""}</span>`;
}

export function packageHref(code: string): string {
  return `${CHECKOUT_PATH}?package=${code}`;
}

/** Whole days, hours, minutes and seconds left to `endsAt` from `now` (never below zero). */
export function remaining(endsAt: string, now: Date): { d: number; h: number; m: number; s: number } {
  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now.getTime()) / 1000));
  return { d: Math.floor(left / 86400), h: Math.floor((left % 86400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60 };
}

const two = (n: number): string => String(n).padStart(2, "0");

function countdown(endsAt: string, now: Date): Markup {
  const r = remaining(endsAt, now);
  return html`
    <p class="us-count-label">The sale ends in</p>
    <div class="us-count" data-us-ends="${endsAt}" role="timer" aria-label="Time left in the sale">
      <div class="us-count-cell"><b data-us-d>${String(r.d)}</b><span>Days</span></div>
      <div class="us-count-cell"><b data-us-h>${two(r.h)}</b><span>Hours</span></div>
      <div class="us-count-cell"><b data-us-m>${two(r.m)}</b><span>Min</span></div>
      <div class="us-count-cell"><b data-us-s>${two(r.s)}</b><span>Sec</span></div>
    </div>`;
}

function card(p: PackPackage, buy: boolean): Markup {
  const copy = PACKAGE_COPY[p.code];
  if (!copy) return html``;
  const save = p.retail_centavos !== null && p.retail_centavos > p.price_centavos ? p.retail_centavos - p.price_centavos : 0;
  return html`
    <article class="us-card" data-package="${p.code}">
      <div class="us-card-pic">${packageImage(p.code, "(min-width: 40rem) 15rem, 60vw")}${copy.times ? html`<span class="us-x3" aria-hidden="true">&times;3</span>` : ""}</div>
      <h3>${copy.name}: ${copy.what}</h3>
      <div class="us-price">${p.retail_centavos !== null ? html`<s><span class="sr-only">Regular price </span>${pesosWhole(p.retail_centavos)}</s>` : ""}<strong>${pesosWhole(p.price_centavos)}</strong></div>
      ${save > 0 ? html`<p class="us-save">You save ${pesosWhole(save)}</p>` : ""}
      <p class="us-ship">Free shipping nationwide</p>
      ${buy ? html`<a class="us-btn" href="${packageHref(p.code)}" data-us-buy="${p.code}">Upgrade with ${copy.name}</a>` : ""}
    </article>`;
}

function endedBlock(pack: Pack): Markup {
  return html`
    <section class="us-ended" data-us-state="ended">
      <h2>${ENDED_TEXT}</h2>
      <a class="us-btn us-btn-inline" href="${LANDING_PATH}">See the Membership Pack, ${pesos(pack.price_centavos)}</a>
    </section>`;
}

/** The store's Terms and Privacy pages under the fine line, the same source and paths as the checkout; a link only where the store has the page. */
function policyLinks(c: PackCtx): Markup {
  const terms = c.policy_links.find((l) => l.path === `/${TERMS_SLUG}/`)?.path ?? "";
  const privacy = c.policy_links.find((l) => l.path === PRIVACY_PATH)?.path ?? "";
  if (!terms && !privacy) return html``;
  return html`<p class="us-legal">${terms ? html`<a class="lnk" href="${terms}" target="_blank" rel="noopener">Website Terms &amp; Conditions</a>` : ""}${privacy ? html`<a class="lnk" href="${privacy}" target="_blank" rel="noopener">Privacy &amp; Cookies Policy</a>` : ""}</p>`;
}

export function upgradeSaleContent(c: PackCtx, pack: Pack, now: Date = new Date()): Markup {
  const packages = salePackages(pack);
  const open = packages.length > 0 && pack.sale !== undefined;
  if (!open) {
    return html`
<div id="us-page"><div class="us-wrap">
  <header class="us-hero">
    <p class="us-pre">FOR NEGOSYOONLINE AFFILIATES</p>
    <h1 class="us-h1">Santé Business Upgrade Sale</h1>
  </header>
  ${endedBlock(pack)}
</div></div>`;
  }
  const buy = c.cta;
  const endsAt = pack.sale?.ends_at ?? "";
  return html`
<div id="us-page" data-us-state="open"><div class="us-wrap">
  <header class="us-hero">
    <p class="us-pre">FOR NEGOSYOONLINE AFFILIATES &middot; <span class="us-nowrap">DEC 1&ndash;10 ONLY</span></p>
    <h1 class="us-h1">Santé Business Upgrade Sale</h1>
    <p class="us-sub">Upgrade from Affiliate to Santé Member and double your retail profit, from 20% to 40%. Free shipping nationwide, until Dec 10.</p>
    <p class="us-opener">You already share Santé Barley as an affiliate. This sale makes it easy to take the next step: become a Santé Member with one package, at a sale price, delivered free.</p>
    ${countdown(endsAt, now)}
  </header>

  <section class="us-section" aria-labelledby="us-h-compare">
    <h2 class="us-h2" id="us-h-compare">Affiliate or Santé Member</h2>
    <div class="us-table-wrap">
      <table class="us-table">
        <colgroup><col class="us-c1"><col class="us-c2"><col class="us-c2"></colgroup>
        <thead><tr><th scope="col"><span class="sr-only">Plan</span></th><th scope="col">Affiliate / Basic</th><th scope="col" class="us-member">Santé Member</th></tr></thead>
        <tbody>
          <tr><th scope="row">Retail profit</th><td>20%</td><td class="us-member us-big">40%</td></tr>
          <tr><th scope="row">Membership</th><td>&mdash;</td><td class="us-member">Lifetime</td></tr>
        </tbody>
      </table>
    </div>
    <p class="us-tagline">Same products. Double the retail profit.</p>
  </section>

  <section class="us-section" id="packages" aria-labelledby="us-h-packages">
    <h2 class="us-h2" id="us-h-packages">Choose your upgrade package</h2>
    ${buy ? "" : html`<p class="us-unavailable" role="status">Membership Pack checkout is not available yet. Please check back soon.</p>`}
    <div class="us-cards">${packages.map((p) => card(p, buy))}</div>
    <p class="us-note">${REGISTRATION_LINE}</p>
    ${buy ? html`<div class="us-cta"><a class="us-btn" href="#packages" data-us-cta>${SALE_CTA}</a></div>` : ""}
  </section>

  <section class="us-section" aria-labelledby="us-h-ship">
    <div class="us-block">
      <h2 id="us-h-ship">Free shipping nationwide</h2>
      <p>Wherever you are in the Philippines, the package comes to you at no shipping cost.</p>
    </div>
  </section>

  <section class="us-section" aria-labelledby="us-h-deadline">
    <div class="us-block">
      <h2 id="us-h-deadline">The sale ends Dec 10, 11:59 PM (Philippine time).</h2>
      <p>After that, the sale prices end.</p>
    </div>
  </section>

  <p class="us-ps">P.S. The sale ends Dec 10, 11:59 PM. Package A is ${pesosWhole(packages[0]?.price_centavos ?? 0)} for 3 boxes, and Package B is ${pesosWhole(packages[1]?.price_centavos ?? 0)} for 1 canister with Stevia, both with free shipping nationwide. Upgrade now and get the 40% retail profit of a Santé Member.</p>
  ${buy ? html`<div class="us-cta"><a class="us-btn" href="#packages" data-us-cta>${SALE_CTA}</a></div>` : ""}
  <p class="us-fine">Prices in PHP. Sale runs Dec 1&ndash;10, 2026.</p>
  ${policyLinks(c)}
</div></div>`;
}

export function upgradeSaleDocument(c: PackCtx, pack: Pack, now: Date = new Date()): Markup {
  return packDocument(c, {
    title: "Santé Business Upgrade Sale",
    content: upgradeSaleContent(c, pack, now),
    head: html`<link rel="stylesheet" href="${asset("css/upgrade-sale.css")}">`,
    scripts: ["js/upgrade-sale.js"],
  });
}
