/* The 12.12 Mega Sale block of the member Dashboard Home (ClickUp z8uq9mr0fk; Coach Ed, SALE-1212-ANSWERS, 2026-12-08: "the hero section of the mockup will appear on the Dashboard home, with view
   details below the countdown ... this will be lived in the dashboard home page. it is not on another page"). Finished HTML, no inline script: the block's sheet and script are css/sale-1212.css and
   js/sale-1212.js. Every price, bundle, stock flag, the phase and the eligibility are the server's (state/), drawn here and again by the script from the JSON block #s12-data. The festive hero is CSS and SVG
   around the real catalog photos (component image_url, read in componentImage(): the one place to swap the photo source); packaging is never redrawn.
   Order: hero, countdown, "View details" (aria-expanded) which reveals the three bundle cards, the trust strip and the final banner. The cart drawer is the slide-in basket of TWCinc's Sante merchant site,
   ported: TWCinc app/business_sites/templates/business_sites/sante_barley/main_site/base.html (Cart drawer), .../static/business_sites/sante_barley/main_site/js/storefront.js (cart drawer section) and
   .../css/storefront.css (sf-drawer rules), filled per Coach Ed's cart preview. After the sale ended the block is one compact "HAS ENDED" strip (the cleaner choice: no hero or prices that cannot be bought). */
import { html, safe, type Markup } from "../../lib/html.ts";
import { PURCHASES_PATH } from "./member.ts";
import { CAMPAIGN_1212, CAMPAIGN_JANUARY, CAMPAIGN_XMAS, CAMPAIGN_YEAR_END, MAX_QTY, countdownParts, countdownTarget, salePercent, type SaleBundle, type SaleCampaign, type SaleComponent, type SaleGift, type SaleState } from "../../lib/sale-1212.ts";
import { asset } from "../../lib/assets.ts";
import { ZIP_PATH, addressPicker, pickerData } from "./address-picker.ts";

export const SALE_STYLES = ["css/pack-picker.css", "css/sale-1212.css"];
export const SALE_SCRIPTS = ["js/pack-address.js", "js/sale-1212.js"];
export const CANISTER = "SPHN01005";
export const BOX = "SPHN01001";
/** The free gift that has a picture on the January cards (the server's gift code), and that picture's own size. */
const PICTURED_GIFT = { code: "GIFT-SHAKER", file: "img/sale-january/shaker.webp", width: 405, height: 700 };
export const ENDED_TEXT = "PROMOTION HAS ENDED";
export const INELIGIBLE_TEXT = "This promotion is exclusive to eligible Santé members and distributors.";

/** "FREE Shaker + Electric Mixer" for a bundle's or a line's complimentary gifts ("" when there are none); a quantity above one reads "2 x Shaker". Gifts never have a price or a control. */
export function giftText(gifts: readonly SaleGift[]): string {
  return gifts.length ? `FREE ${gifts.map((g) => (g.qty > 1 ? `${String(g.qty)} x ${g.name}` : g.name)).join(" + ")}` : "";
}

/** Where a component's photo comes from: the catalog photo the API sent (state/ component image_url). The one place to point at Coach Ed's own front packshots when they arrive. */
export function componentImage(c: SaleComponent | undefined): string {
  return c?.image_url ?? "";
}

/** "₱1,680" (whole pesos) or "₱1,680.50". */
export function peso(centavos: number): string {
  const whole = Math.floor(centavos / 100);
  const c = centavos % 100;
  return `₱${whole.toLocaleString("en-US")}${c ? `.${String(c).padStart(2, "0")}` : ""}`;
}

/** "December 10" in Manila time from the sale's start instant ("" when it is not a date). */
export function startDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "long", day: "numeric" }).format(d);
}

const ICONS: Record<string, string> = {
  cart: '<path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M8 13.5h2M12 13.5h2M16 13.5h.01M8 17h2M12 17h2"/>',
  percent: '<path d="M18 6 6 18"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  truck: '<path d="M3 7h10v9H3zM13 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.2 2.9 7.6 7 9.5 4.1-1.9 7-5.3 7-9.5V6z"/><path d="m8.8 12.2 2.3 2.3 4.3-4.6"/>',
  users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16 14.2c2.6-.3 4.4 1.2 5 4.3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  chevdown: '<path d="m6 9 6 6 6-6"/>',
  chevup: '<path d="m6 15 6-6 6 6"/>',
  userplus: '<circle cx="9.5" cy="8" r="3.4"/><path d="M3 20c.5-3.6 3-5.6 6.5-5.6s6 2 6.5 5.6"/><path d="M19 8v6M16 11h6"/>',
  gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20"/><path d="M12 8.5C10 8.5 7.5 8 7.5 6a2 2 0 0 1 3.4-1.4L12 5.8l1.1-1.2A2 2 0 0 1 16.5 6c0 2-2.5 2.5-4.5 2.5z"/>',
  arrowright: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
/** A JSON data block for the page script ("<", ">", "&" escaped, so no value can end the tag). */
export function jsonBlock(id: string, data: unknown): Markup {
  const text = JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  return safe(`<script type="application/json" id="${id}">${text}</script>`);
}

export function icon(name: string, cls = "s12-ico"): Markup {
  return html`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${safe(ICONS[name] ?? "")}</svg>`;
}

function img(url: string, cls: string): Markup {
  return url
    ? html`<img class="${cls}" src="${url}" alt="" loading="lazy" decoding="async" draggable="false">`
    : html`<span class="${cls} s12-ph" aria-hidden="true"></span>`;
}

/** The bundle cards' picture: Coach Ed's own composed packshot of each bundle (2026-12-08), shown as is, 3:2, never stretched (object-fit: contain in a 3:2 area). Keyed by bundle id: the one place to swap a card's picture.
    A bundle with no entry falls back to the catalog photos composed in composition(). */
export const BUNDLE_PACKSHOTS: Record<string, { file: string; width: number; height: number }> = {
  "SALE1212-A": { file: "img/sale-1212/bundle-a-canister-duo.webp", width: 1200, height: 800 },
  "SALE1212-B": { file: "img/sale-1212/bundle-b-8x-sb10.webp", width: 1536, height: 1024 },
  "SALE1212-C": { file: "img/sale-1212/bundle-c-canister-plus-4-sb10.webp", width: 1536, height: 1024 },
  "XMAS-A": { file: "img/sale-xmas/bundle-a.webp", width: 1254, height: 1254 },
  "XMAS-B": { file: "img/sale-xmas/bundle-b.webp", width: 1254, height: 1254 },
  "XMAS-C": { file: "img/sale-xmas/bundle-c.webp", width: 1254, height: 1254 },
  "YE-A": { file: "img/sale-year-end/bundle-a.webp", width: 1254, height: 1254 },
  "YE-B": { file: "img/sale-year-end/bundle-b.webp", width: 1254, height: 1254 },
  "YE-C": { file: "img/sale-year-end/bundle-c.webp", width: 1254, height: 1254 },
  /* YEAR-END-BUNDLES-AB (ClickUp z8uq9mywgv): the changed bundles have new ids. YE-A and YE-B stay above, so the backend and the frontend can deploy or roll back in either order. */
  "YE-A6": { file: "img/sale-year-end/bundle-a6.webp", width: 1254, height: 1254 },
  "YE-B3": { file: "img/sale-year-end/bundle-b3.webp", width: 1254, height: 1254 },
  /* The January Stock-Up Sale sells the same three bundles, so it shows the same pictures. */
  "JAN-A": { file: "img/sale-year-end/bundle-a6.webp", width: 1254, height: 1254 },
  "JAN-B": { file: "img/sale-year-end/bundle-b3.webp", width: 1254, height: 1254 },
  "JAN-C": { file: "img/sale-year-end/bundle-c.webp", width: 1254, height: 1254 },
};

/** The first catalog photo of a component code across the bundles ("" when the catalog has none). */
export function photoOf(bundles: readonly SaleBundle[], code: string): string {
  for (const b of bundles) for (const c of b.components) if (c.code === code && componentImage(c)) return componentImage(c);
  return "";
}

/** A bundle's picture: the real photos only, side by side. The canister is the tall product and the box stands at about 82% of its height (CSS), nothing is stretched (object-fit: contain). */
export function composition(b: SaleBundle): Markup {
  const shot = Object.hasOwn(BUNDLE_PACKSHOTS, b.id) ? BUNDLE_PACKSHOTS[b.id] : undefined;
  if (shot) return html`<img class="s12-packshot" src="${asset(shot.file)}" alt="${b.description}" width="${String(shot.width)}" height="${String(shot.height)}" loading="lazy" decoding="async" draggable="false">`;
  const cans = b.components.filter((c) => c.code === CANISTER);
  const boxes = b.components.filter((c) => c.code !== CANISTER);
  const canN = cans.reduce((n, c) => n + c.qty, 0);
  const boxN = boxes.reduce((n, c) => n + c.qty, 0);
  const canImg = componentImage(cans[0]);
  const boxImg = componentImage(boxes[0]);
  const cols = boxN >= 8 ? 4 : boxN >= 4 ? 2 : Math.max(1, boxN);
  const label = b.components.map((c) => `${c.qty} ${c.name}`).join(", ");
  return html`<div class="s12-pic${canN ? " has-can" : ""}${boxN ? " has-box" : ""}" role="img" aria-label="${label}">
    ${canN ? html`<div class="s12-cans n${String(canN)}">${Array.from({ length: canN }, () => img(canImg, "s12-can"))}</div>` : ""}
    ${boxN ? html`<div class="s12-boxes c${String(cols)} r${boxN > cols ? "2" : "1"}${canN ? " beside" : ""}">${Array.from({ length: boxN }, () => img(boxImg, "s12-box"))}</div>` : ""}
  </div>`;
}

/* ---- the campaigns' copy and art (the config the shared block draws; ClickUp z8uq9mu87d). 12.12 is the unchanged default. ---- */
export interface HeroImage { file: string; width: number; height: number; frame?: { width: number; height: number } }
export type CampaignView = {
  campaign: SaleCampaign; title: string; theme: string; hero: HeroImage; heroAlt: string; heroHeading: string;
  countDates: string; discountLabel: string; ctaBefore: string; ctaDuring: string; opensNote: string; bar: string; badge: boolean; cardHeader: boolean;
  trust: [string, string][]; finalTitle: string; finalLine: string; endedLine: string; storageKey: string; purchases: { headline: string; label: string; expired: string; note: string };
  /** The compact strip after the end (ENDED_TEXT when unset). */
  overText?: string;
  /** Cards with a visible name, a quantity selector and a Buy Now button (Year-End, ClickUp z8uq9mykg1). */
  buyNow?: boolean;
  /** Set when the percent and the gifts are whatever the server sends now: the texts below carry "{p}" for the percent, [with, without] a percent. The page script redraws them when the server's answer differs from the page. */
  live?: { alt: LiveText; heading: LiveText; discount: LiveText; trust: LiveText };
  /** Best-before lines by component product code, shown on each card, cart line and in the checkout summary. */
  bestBefore?: Readonly<Record<string, string>>;
};
export type LiveText = [string, string];
/** The text for a percent: the first form with {p} filled in, or the second when there is no one percent to state. */
export const liveText = (t: LiveText, pct: number): string => (pct > 0 ? t[0].replaceAll("{p}", String(pct)) : t[1]);
/** A bundle's best-before lines, one for each product in it, in the bundle's own order. */
export const bestBeforeLines = (b: SaleBundle, dates: CampaignView["bestBefore"]): string[] =>
  b.components.flatMap((c) => (dates && Object.hasOwn(dates, c.code) ? [dates[c.code]!] : []));
export const HERO_DESKTOP: HeroImage = { file: "img/12-12-mega-sale-hero-2000x667.webp", width: 2000, height: 667 };
export const HERO_PHONE: HeroImage | null = null;
export const HERO_ALT = "Santé 12.12 Mega Sale, 70% OFF on select bundles.";
const TRUST_1212: [string, string][] = [["percent", "70% OFF Exclusive Bundles"], ["truck", "Free Shipping Nationwide"], ["shield", "Secure Checkout"], ["users", "Exclusive for Members & Distributors"]];
export const VIEW_1212: CampaignView = {
  campaign: CAMPAIGN_1212, title: "12.12 Mega Sale", theme: "", hero: HERO_DESKTOP, heroAlt: HERO_ALT, heroHeading: "12.12 Mega Sale: 70% off select Santé bundles, December 10 to 15, 2026",
  countDates: "December 10–15, 2026 Only!", discountLabel: "12.12 Discount (70%)", ctaBefore: "VIEW 70% OFF DEALS", ctaDuring: "SHOP NOW – 70% OFF", opensNote: "Opens Dec 10, 12:00 AM", bar: "Shop Our 12.12 Exclusive Bundles", badge: true, cardHeader: true,
  trust: TRUST_1212, finalTitle: "Stock Up. Save More. Live Healthier!", finalLine: "December 10–15, 2026 Only · Until Supplies Last", endedLine: "The 12.12 Mega Sale has ended.", storageKey: "no_sale1212_cart_v1",
  purchases: { headline: "12.12 Mega Sale order", label: "12.12 Mega Sale", expired: "The payment page expired before payment was made. Place a new order from the 12.12 Mega Sale.", note: "" },
};
/** The Christmas Wellness Gift Sale (Coach Ed, XMAS-GIFT-BUILD, 2026-12-15): 60% off, free shipping nationwide, free gifts; art is Coach Ed's supplied 2000x667 banner and the three 1254x1254 bundle packshots. */
export const VIEW_XMAS: CampaignView = {
  campaign: CAMPAIGN_XMAS, title: "Christmas Wellness Gift Sale", theme: " s12-xmas", hero: { file: "img/sale-xmas/hero-banner-2000x667.webp", width: 2000, height: 667 },
  heroAlt: "Santé Christmas Gift Sale, 60% OFF on exclusive bundles with free gifts.", heroHeading: "Christmas Wellness Gift Sale: 60% off exclusive Santé bundles with free gifts, December 16 to 25, 2026",
  countDates: "December 16–25, 2026 · 60% OFF · Free Shipping Nationwide", discountLabel: "Christmas Discount (60%)", ctaBefore: "VIEW 60% OFF DEALS", ctaDuring: "SHOP NOW – 60% OFF", opensNote: "Opens Dec 16, 12:00 AM", bar: "Shop Our Christmas Exclusive Bundles", badge: false, cardHeader: false,
  trust: [["percent", "60% OFF Exclusive Bundles"], ["truck", "Free Shipping Nationwide"], ["shield", "Secure Checkout"], ["users", "Exclusive for Members & Distributors"]],
  finalTitle: "Give the Gift of Wellness!", finalLine: "December 16–25, 2026 Only · Until Supplies Last", endedLine: "The Christmas Wellness Gift Sale has ended.", storageKey: "no_salexmas_cart_v1",
  purchases: { headline: "Christmas Wellness Gift Sale order", label: "Christmas Wellness Gift Sale", expired: "The payment page expired before payment was made. Place a new order from the Christmas Wellness Gift Sale.", note: "Includes your FREE gifts." },
};
/** The Year-End Mega Clearance Sale (Coach Ed, YEAR-END-CLEARANCE-BUILD, 2026-12-26): 75% off, free shipping nationwide, prepaid only, no freebies; art is Coach Ed's supplied 2000x667 banner and the three 1254x1254 bundle images. */
export const VIEW_YEAR_END: CampaignView = {
  campaign: CAMPAIGN_YEAR_END, title: "Year-End Mega Clearance Sale", theme: " s12-yearend", hero: { file: "img/sale-year-end/hero-banner-2000x667.webp", width: 2000, height: 667 },
  heroAlt: "Santé Year-End Mega Clearance, 75% OFF. Biggest discount, last sale of 2026.", heroHeading: "Year-End Mega Clearance Sale: 75% off Santé Barley bundles, December 26 to 31, 2026",
  countDates: "December 26–31, 2026 Only", discountLabel: "Year-End Discount (75%)", ctaBefore: "VIEW PROMO BUNDLES", ctaDuring: "VIEW PROMO BUNDLES", opensNote: "Opens Dec 26, 12:00 AM", bar: "Shop Our Year-End Clearance Bundles", badge: true, cardHeader: false, buyNow: true,
  trust: [["percent", "75% OFF Clearance Bundles"], ["truck", "Free Shipping Nationwide"], ["shield", "Secure Checkout"], ["users", "Exclusive for Members & Distributors"]],
  finalTitle: "Year-End Mega Clearance Sale", finalLine: "December 26–31, 2026 Only · Until Supplies Last", endedLine: "Year-End Clearance Sale Has Ended.", overText: "Year-End Clearance Sale Has Ended.", storageKey: "no_saleyearend_cart_v1",
  purchases: { headline: "Year-End Mega Clearance Sale order", label: "Year-End Mega Clearance Sale", expired: "The payment page expired before payment was made. Place a new order from the Year-End Mega Clearance Sale.", note: "" },
};
/* THE JANUARY SALE'S TWO DATED PARTS (Coach Ed, JANUARY-SALE-DATES-BY-PART): the one place that defines them. Each part has its own dates and banner picture; the server's server_now says which
   one a page shows (byPart), never the browser's clock and never the percent. Nothing of the second part is drawn before its instant. */
const JANUARY_PART_2_FROM = "2027-01-14T00:00:00+08:00";
function januaryDates(range: string, spoken: string, banner: string): Pick<CampaignView, "hero" | "countDates" | "finalLine"> & { live: NonNullable<CampaignView["live"]> } {
  return {
    hero: { file: `img/sale-january/${banner}`, width: 2000, height: 667 },
    countDates: `${range} Only`,
    finalLine: `${range} Only · Until Supplies Last`,
    live: {
      alt: [`Santé January Stock-Up Sale, {p}% OFF. ${range}.`, `Santé January Stock-Up Sale. ${range}.`],
      heading: [`January Stock-Up Sale: {p}% off Santé Barley bundles, ${spoken}`, `January Stock-Up Sale: Santé Barley bundles, ${spoken}`],
      discount: ["January Discount ({p}%)", "January Discount"],
      trust: ["{p}% OFF Stock-Up Bundles", "Stock-Up Bundles"],
    },
  };
}
const JANUARY_PART_1 = januaryDates("January 1–13, 2027", "January 1 to 13, 2027", "hero-banner-2000x667.webp");
const JANUARY_PART_2 = januaryDates("January 14–31, 2027", "January 14 to 31, 2027", "hero-banner-b-2000x667.webp");

/** The January Stock-Up Sale (parent task z8uq9mywgt): the Year-End page, layout and checkout (Coach Ed, JANUARY-PROMO-FORMAT-AS-YEAR-END). The banner has no percent in it; the page lays it over from the server's prices. */
export const VIEW_JANUARY: CampaignView = {
  campaign: CAMPAIGN_JANUARY, title: "January Stock-Up Sale", theme: " s12-yearend s12-january", ...JANUARY_PART_1,
  heroAlt: "", heroHeading: "", discountLabel: "", trust: [["percent", ""], ["truck", "Free Shipping Nationwide"], ["shield", "Secure Checkout"], ["users", "Exclusive for Members & Distributors"]],
  ctaBefore: "VIEW PROMO BUNDLES", ctaDuring: "VIEW PROMO BUNDLES", opensNote: "Opens Jan 1, 12:00 AM", bar: "Shop Our January Stock-Up Bundles", badge: true, cardHeader: false, buyNow: true,
  finalTitle: "January Stock-Up Sale", endedLine: "January Stock-Up Sale Has Ended.", overText: "January Stock-Up Sale Has Ended.", storageKey: "no_salejanuary_cart_v1",
  purchases: { headline: "January Stock-Up Sale order", label: "January Stock-Up Sale", expired: "The payment page expired before payment was made. Place a new order from the January Stock-Up Sale.", note: "Includes your FREE gifts." },
  bestBefore: { SPHN01005: "Canister: Best before July 2027", SPHN01001: "SB 10's: Best before September 2027" },
};
/** The view and the state a page draws for the January sale's part at the server's instant: before the second part, the countdown ends where the first part does; from then on the second part's
    dates and picture, with the server's own end. Every other view is returned as given. */
function byPart(view: CampaignView, s: SaleState): [CampaignView, SaleState] {
  if (view !== VIEW_JANUARY) return [view, s];
  return Date.parse(s.server_now) >= Date.parse(JANUARY_PART_2_FROM) ? [{ ...view, ...JANUARY_PART_2 }, s] : [view, { ...s, ends_at: JANUARY_PART_2_FROM }];
}

/** The view of a campaign (12.12 for anything unknown). */
export const viewOf = (c: SaleCampaign): CampaignView => (c.key === "january" ? VIEW_JANUARY : c.key === "yearend" ? VIEW_YEAR_END : c.key === "xmas" ? VIEW_XMAS : VIEW_1212);

function addButton(b: SaleBundle, s: SaleState, buyNow = false): Markup {
  if (s.state === "before") return html`<button type="button" class="s12-add" disabled data-s12-add="${b.id}">${startDay(s.starts_at) ? `Available ${startDay(s.starts_at)}` : "Not open yet"}</button>`;
  if (b.sold_out) return html`<button type="button" class="s12-add" disabled data-s12-add="${b.id}">Sold Out</button>`;
  if (!s.eligible) return html`<button type="button" class="s12-add" disabled data-s12-add="${b.id}">Members and distributors only</button>`;
  return html`<button type="button" class="s12-add" data-s12-add="${b.id}">${icon("cart", "s12-ico s12-ico-btn")}<span>${buyNow ? "Buy Now" : "Add to Cart"}</span></button>`;
}

/** The card's quantity selector (Year-End): the page script reads it when Buy Now is pressed. Shown only where the button can be pressed. */
function quantity(b: SaleBundle, s: SaleState): Markup {
  if (s.state !== "during" || !s.eligible || b.sold_out) return html``;
  return html`<div class="s12-pickrow"><span aria-hidden="true">Quantity</span><div class="s12-qty s12-pick" role="group" aria-label="Quantity of ${b.name}">
      <button type="button" data-s12-pick="-1" aria-label="Decrease quantity of ${b.name}" disabled>−</button><b data-s12-pick-n="${b.id}" aria-live="polite">1</b><button type="button" data-s12-pick="1" aria-label="Increase quantity of ${b.name}">+</button>
    </div></div>`;
}

/** The scalloped red badge shape, one SVG shared by the three cards (16 scallops, white outline). */
const BADGE = safe((() => {
  const pts: string[] = [];
  for (let i = 0; i < 32; i++) { const r = i % 2 ? 41 : 49; const a = (i * Math.PI) / 16; pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`); }
  return `<svg class="s12-badge-bg" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><polygon points="${pts.join(" ")}" fill="#E50914" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>`;
})());

function card(b: SaleBundle, s: SaleState, v: CampaignView): Markup {
  /* A live view's figures carry the bundle's id, so the page script can redraw them. */
  const mark = (part: string): Markup => (v.live ? html` data-s12-${safe(part)}="${b.id}"` : html``);
  const picture = (): Markup | string => v.campaign === CAMPAIGN_JANUARY
    ? html`<img class="s12-gift-pic"${mark("gift-pic")} src="${asset(PICTURED_GIFT.file)}" alt="" width="${String(PICTURED_GIFT.width)}" height="${String(PICTURED_GIFT.height)}" loading="lazy" draggable="false"${b.gifts.some((g) => g.code === PICTURED_GIFT.code) ? "" : safe(" hidden")}>`
    : "";
  const gift = (hidden: boolean): Markup => html`<p class="s12-gift"${mark("gift")}${hidden ? safe(" hidden") : ""}>${picture()}${icon("gift", "s12-ico s12-ico-gift")}<span${mark("gift-text")}>${giftText(b.gifts)}</span></p>`;
  const dates = bestBeforeLines(b, v.bestBefore);
  const pct = b.retail_centavos > 0 ? Math.round((b.savings_centavos / b.retail_centavos) * 100) : 0;
  return html`<article class="s12-card${v.cardHeader ? "" : " s12-card-bare"}${b.sold_out ? " is-out" : ""}" data-s12-card="${b.id}" aria-labelledby="s12-n-${b.id}">
  ${v.cardHeader ? html`<header class="s12-card-h"><span class="s12-label">${b.label}</span><h3 id="s12-n-${b.id}">${b.name}</h3></header>` : v.buyNow ? html`` : html`<h3 id="s12-n-${b.id}" class="s12-sr">${b.name}</h3>`}
  <div class="s12-card-b">
    <div class="s12-pic-wrap">${composition(b)}${pct > 0 && v.badge ? html`<span class="s12-badge"${mark("badge")} role="img" aria-label="${String(pct)} percent off">${BADGE}<b>${String(pct)}%</b><i>OFF</i></span>` : ""}</div>
    ${v.buyNow ? html`<h3 id="s12-n-${b.id}" class="s12-name">${b.name}</h3>` : ""}
    <p class="s12-desc">${b.description}</p>
    ${dates.length ? html`<p class="s12-bb">${dates.map((d) => html`<span>${d}</span>`)}</p>` : ""}
    ${b.gifts.length ? gift(false) : v.live ? gift(true) : ""}
    <p class="s12-prices"><s${mark("srp")} aria-label="Retail value ${peso(b.retail_centavos)}">${peso(b.retail_centavos)}</s><strong${mark("price")}>${peso(b.price_centavos)}</strong></p>
    <p class="s12-save"${mark("off")}>SAVE ${peso(b.savings_centavos)}</p>
    ${v.buyNow ? quantity(b, s) : ""}
    ${addButton(b, s, v.buyNow)}
  </div>
</article>`;
}

/* HERO IMAGES. The frame's aspect ratio is the image's own width/height, never a literal in the CSS, so whatever ratio Coach Ed sends fits with no crop and no stretch.
   Current state (Coach Ed, SALE-1212-BANNER-FILE, 2026-12-09): his final 2000x667 banner is HERO_DESKTOP, shown as supplied with no `frame` override; there is no phone file, so HERO_PHONE is null and the same image fills the phone width (phone frame ratio 2000 / 667).
   To swap a banner later (drop the files into public/assets/sante/img/ first):
   1. Desktop: set HERO_DESKTOP to { file: "img/<new-file>.webp", width: <its pixel width>, height: <its pixel height> }. The optional `frame` property (a different frame ratio around a smaller interim image) stays unused.
   2. Phone (optional): set HERO_PHONE from null to { file: "img/<new-phone-file>.webp", width: <its pixel width>, height: <its pixel height> }; the <source media="(max-width: 767px)"> and the phone frame ratio then follow it.
   3. Add each new file to VERSIONS in src/lib/assets.ts (8-hex cache-buster, e.g. the first 8 hex of its sha256). */

/** The hero: Coach Ed's supplied banner as one image inside a frame of the image's own ratio (never stretched, cropped or redrawn); the countdown panel overlaps its plain green foot. The page heading is visually hidden so the banner's own headline is not repeated. */
export function hero(desktop: HeroImage = HERO_DESKTOP, phone: HeroImage | null = HERO_PHONE, text: { alt: string; heading: string; id: string } = { alt: HERO_ALT, heading: "12.12 Mega Sale: 70% off select Santé bundles, December 10 to 15, 2026", id: "s12-h" }, over: Markup = html``): Markup {
  const d = desktop.frame ?? desktop;
  const m = phone ?? desktop; // phone frame: the phone file's own size, else the desktop image's OWN size (never a `frame` override), so a wide desktop file fills the phone width with no bars
  const vars = `--s12-ar: ${String(d.width)} / ${String(d.height)}; --s12-ar-m: ${String(m.width)} / ${String(m.height)};`;
  const src = phone ? html`<source media="(max-width: 767px)" srcset="${asset(phone.file)}" width="${String(phone.width)}" height="${String(phone.height)}">` : "";
  return html`<div class="s12-hero" style="${vars}"><h2 id="${text.id}" class="s12-sr">${text.heading}</h2>
  <picture class="s12-hero-pic">${src}<img class="s12-hero-img" src="${asset(desktop.file)}" alt="${text.alt}" width="${String(desktop.width)}" height="${String(desktop.height)}" fetchpriority="high" decoding="async" draggable="false"></picture>${over}</div>`;
}

function blocks(s: SaleState, now: Date): Markup {
  const p = countdownParts(countdownTarget(s), now.getTime());
  const two = (n: number) => String(n).padStart(2, "0");
  const cell = (k: string, n: number, l: string) => html`<div class="s12-cell"><b data-s12-${k}>${two(n)}</b><span>${l}</span></div>`;
  return html`${cell("d", p.d, "Days")}${cell("h", p.h, "Hours")}${cell("m", p.m, "Minutes")}${cell("s", p.s, "Seconds")}`;
}

/** The countdown label for the server's phase (never the browser clock). */
export function countdownLabel(state: SaleState["state"]): string {
  return state === "before" ? "SALE STARTS IN:" : state === "during" ? "SALE ENDS IN:" : ENDED_TEXT;
}

/** The primary CTA's copy for the server's phase (an en dash, Coach Ed's SALE-1212-CTA-SPEC). */
export function ctaText(state: SaleState["state"], v: CampaignView = VIEW_1212): string {
  return state === "before" ? v.ctaBefore : v.ctaDuring;
}

function countdown(s: SaleState, now: Date, v: CampaignView): Markup {
  return html`<div class="s12-count">
  <div class="s12-count-l">${icon("calendar", "s12-ico s12-ico-cal")}<div><h3 id="s12-count-h">${v.title}</h3><p>${v.countDates}</p></div></div>
  <div class="s12-count-r">
    <p class="s12-count-label" data-s12-label>${countdownLabel(s.state)}</p>
    <div class="s12-blocks" role="timer" aria-live="off" aria-label="${s.state === "before" ? "Time until the sale starts" : "Time left in the sale"}" data-s12-count>${blocks(s, now)}</div>
  </div>
</div>`;
}

/** The slide-in basket, ported from TWCinc's sf-drawer (head: back arrow and "Continue Shopping" with the item count, Clear Basket; the shop row; body; foot with the total and Proceed To Checkout),
    filled per Coach Ed's cart preview. Closed it is off screen (aria-hidden, no focus); the checkout form opens inside it. */
function drawer(idem: string, v: CampaignView): Markup {
  const live = v.live ? safe(' data-s12-live="discount"') : "";
  return html`<div class="s12-drawer-overlay" id="s12-overlay" hidden></div>
<aside class="s12-drawer" id="s12-drawer" role="dialog" aria-modal="true" aria-hidden="true" aria-label="Shopping basket" tabindex="-1" ${pickerData(ZIP_PATH)}>
  <header class="s12-drawer-head">
    <button type="button" class="s12-drawer-back" data-s12-close aria-label="Continue shopping">&#8592;</button>
    <div class="s12-drawer-title"><strong data-s12-title>Continue Shopping</strong><span data-s12-meta>0 items</span></div>
    <button type="button" class="s12-drawer-clear" data-s12-clear>Clear Basket</button>
  </header>
  <div class="s12-drawer-shop"><span class="s12-drawer-shop-name">${icon("cart", "s12-ico s12-ico-sm")} Your Shopping Cart</span><span class="s12-drawer-pill" data-s12-pill>0 items</span></div>
  <div class="s12-drawer-body">
    <div data-s12-view="cart">
      <p class="s12-empty" data-s12-empty>Your basket is empty. Add a bundle to start your order.</p>
      <div class="s12-lines" data-s12-lines></div>
      <dl class="s12-sum" data-s12-sum>
        <div><dt>Total retail value</dt><dd class="s12-strike" data-s12-retail></dd></div>
        <div><dt${live}>${v.discountLabel}</dt><dd class="s12-red" data-s12-discount></dd></div>
        <div><dt>Shipping</dt><dd class="s12-free">FREE</dd></div>
      </dl>
    </div>
    <form class="s12-co" data-s12-view="checkout" data-idem="${idem}" novalidate hidden>
      <button type="button" class="s12-back" data-s12-back>&larr; Back to cart</button>
      <h3>Delivery details</h3>
      <div class="fld"><label for="s12-name">Receiver name *</label><input class="inp" id="s12-name" name="receiver_name" maxlength="120" autocomplete="name"><p class="err" data-s12-err="receiver_name" hidden></p></div>
      <div class="fld"><label for="s12-mobile">Mobile number *</label><div class="s12-phone"><span aria-hidden="true">+63</span><input class="inp" id="s12-mobile" name="receiver_mobile" maxlength="14" inputmode="tel" autocomplete="tel-national" placeholder="9XX XXX XXXX"></div><p class="err" data-s12-err="receiver_mobile" hidden></p></div>
      ${addressPicker({ style: "ob", zipName: "zip", ids: { province: "s12-province", city: "s12-city", barangay: "s12-barangay", zip: "s12-zip" }, values: { province: "", city: "", barangay: "", zip: "" }, errors: {} })}
      <div class="fld"><label for="s12-line">Street name, Building, House no. *</label><input class="inp" id="s12-line" name="line" maxlength="200" autocomplete="address-line1"><p class="err" data-s12-err="line" hidden></p></div>
      <div class="fld"><label for="s12-landmark">Landmark *</label><input class="inp" id="s12-landmark" name="landmark" maxlength="200"><p class="err" data-s12-err="landmark" hidden></p></div>
      ${v.bestBefore ? html`<div class="s12-review" data-s12-review></div>` : ""}
      <p class="s12-pay">Pay with GCash, Maya, card or bank on Xendit, our secure payment page. Prepaid only, no cash on delivery.</p>
      <p class="s12-err" data-s12-co-err role="alert" hidden></p>
      <button type="submit" class="s12-proceed" data-s12-place><span>PLACE ORDER AND PAY</span></button>
    </form>
    <section class="s12-placed" data-s12-placed hidden aria-live="polite"><h3>Your order is placed. Taking you to payment…</h3><p>Order <strong data-s12-placed-no></strong></p><p><a class="s12-link" data-s12-placed-link href="${PURCHASES_PATH}">Continue to payment</a></p></section>
  </div>
  <footer class="s12-drawer-foot" data-s12-foot>
    ${v.live ? html`<p class="s12-line-desc" data-s12-nogift role="status" hidden></p>
    ` : ""}<div class="s12-drawer-total"><span>Total to pay</span><strong data-s12-total></strong></div>
    <p class="s12-yousave" data-s12-save></p>
    <p class="s12-err" data-s12-msg role="alert" hidden></p>
    <button type="button" class="s12-proceed" data-s12-proceed><span>PROCEED TO CHECKOUT</span></button>
    <p class="s12-drawer-note">Secure Checkout · Prepaid Only · Free Shipping Nationwide</p>
  </footer>
</aside>
<div class="s12-sticky" data-s12-sticky hidden><div><span><b data-s12-sticky-n>0 Bundles in Cart</b><i data-s12-sticky-total></i></span><button type="button" data-s12-open>VIEW CART</button></div></div>`;
}

/** The block for the top of the member Home. `idem` is one idempotency key per page view (the order's submit_key). */
export function saleSection(state: SaleState, now: Date, idem: string, campaignView: CampaignView = VIEW_1212): Markup {
  const [view, s] = byPart(campaignView, state);
  /* A live view's percent texts are filled from the server's prices before anything is drawn. */
  const pct = view.live ? salePercent(s.bundles) : 0;
  const v: CampaignView = view.live ? { ...view, heroAlt: liveText(view.live.alt, pct), heroHeading: liveText(view.live.heading, pct), discountLabel: liveText(view.live.discount, pct), trust: [["percent", liveText(view.live.trust, pct)], ...view.trust.slice(1)] } : view;
  /* The percent over the banner (its picture has none). Decoration only: the image's alt says the same. */
  const over = v.live ? html`<p class="s12-hero-pct" aria-hidden="true" data-s12-hero-pct${pct > 0 ? "" : safe(" hidden")}><b data-s12-live="pct">${pct > 0 ? `${String(pct)}%` : ""}</b><span>OFF</span></p>` : html``;
  if (s.state === "after") return html`<section class="s12 s12-over${v.theme}" id="s12" aria-label="${v.title}"><p role="status">${v.overText ?? ENDED_TEXT}</p></section>`;
  const data = { phase: s.state, starts_at: s.starts_at, ends_at: s.ends_at, server_now: s.server_now, eligible: s.eligible, reason: s.reason, bundles: s.bundles.map((b) => ({ ...b, packshot: Object.hasOwn(BUNDLE_PACKSHOTS, b.id) ? asset(BUNDLE_PACKSHOTS[b.id].file) : "" })), api: v.campaign.api, max: MAX_QTY, orders: v.campaign.ordersPath, key: v.storageKey, ended: v.endedLine, ...(v.live ? { live: v.live } : {}), ...(v.bestBefore ? { bestBefore: v.bestBefore } : {}), ...(v.campaign === CAMPAIGN_JANUARY ? { giftPic: PICTURED_GIFT.code } : {}) };
  return html`<section class="s12${v.theme}" id="s12" aria-labelledby="s12-h">
${hero(v.hero, campaignView === VIEW_1212 ? HERO_PHONE : null, { alt: v.heroAlt, heading: v.heroHeading, id: "s12-h" }, over)}
${countdown(s, now, v)}
<div class="s12-more">
  <button type="button" class="s12-viewbtn"${s.state === "before" ? html` disabled aria-disabled="true"` : ""} id="s12-view" aria-expanded="false" aria-controls="s12-details">${icon("cart", "s12-ico s12-cta-cart")}<span class="s12-cta-t s12-cta-open">${ctaText(s.state, v)}</span><span class="s12-cta-t s12-cta-close">Hide Promo Bundles</span>${icon("chevdown", "s12-ico s12-chev s12-chev-dn")}${icon("chevup", "s12-ico s12-chev s12-chev-up")}</button>
  <p class="s12-cta-note">${s.state === "before" ? v.opensNote : "3 Exclusive Bundles · Free Shipping Nationwide"}</p>
</div>
<div class="s12-details" id="s12-details" hidden>
  <div class="s12-bar"><h3 class="s12-bar-t">${v.bar}</h3><div class="s12-bar-r"><a class="s12-orders" href="${PURCHASES_PATH}">My Purchases</a><button type="button" class="s12-cartbtn" data-s12-open aria-label="Shopping cart, 0 bundles">${icon("cart", "s12-ico s12-ico-sm")} <span>Cart <span data-s12-count-badge>(0)</span></span></button></div></div>
  <div class="s12-bundles" id="s12-bundles">
    ${s.eligible ? "" : html`<p class="s12-note s12-note-no" role="status">${INELIGIBLE_TEXT}</p>`}
    <div class="s12-cards">${s.bundles.map((b) => card(b, s, v))}</div>
  </div>
  <ul class="s12-trust">${v.trust.map(([i, t]) => html`<li>${icon(i, "s12-ico s12-ico-trust")}<span${v.live && i === "percent" ? safe(' data-s12-live="trust"') : ""}>${t}</span></li>`)}</ul>
  <div class="s12-final"><div class="s12-final-in">
    <h3>${icon(v.campaign.key === "xmas" ? "gift" : "cart", "s12-ico s12-ico-final")}<span>${v.finalTitle}</span></h3>
    <p>${v.finalLine}</p><p>Prepaid Only · Free Shipping Nationwide</p>
  </div></div>
</div>
${drawer(idem, v)}
${jsonBlock("s12-data", data)}
</section>`;
}
