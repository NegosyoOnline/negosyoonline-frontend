/* The member Product Information Center catalog (ClickUp z8uq9mq1uj, PIC FE-1; design Reference 2, global look Reference 1).
   Plain server-rendered markup: the category entries and cards are links, search and sort are one GET form (the sort is the house
   pk-select dropdown, submitted by js/pic-catalog.js; a <noscript> Apply button covers no script). Every piece of text goes through the html helper
   (escaped); images only through safeImage. No price, cart, quantity, stock or order control: orders go through the official site. */
import { html, safe, type Markup } from "../../lib/html.ts";
import { PIC_SORTS, type PicBanner, type PicCatalog, type PicCategory, type PicIcon, type PicImage, type PicProduct, type PicSort } from "../../lib/pic-api.ts";
import { safeImage } from "./shop-shell.ts";

export const PIC_TITLE = "Product Information Center";
export const PIC_SUBTITLE = "Learn, understand and explore the complete range of Santé products.";
export const PIC_SEARCH_PLACEHOLDER = "Search products...";
export const SAMPLE_BADGE = "Development sample: not verified";
export const NO_PRODUCTS = "No products match your search. Try another word or category.";
export const NO_CATALOG = "Product information will appear here once products are published.";
export const LOAD_ERROR = "We could not load the products just now. Please try again.";
export const PRODUCTS_PATH = "/dashboard/products/";
export const SORT_LABELS: Record<PicSort, string> = { featured: "Featured", name_asc: "Product Name A to Z", name_desc: "Product Name Z to A", recent: "Recently Added" };
export const BADGE_LABELS = { featured: "Featured", new: "New" } as const;

export type CatalogQuery = { category: string; q: string; sort: PicSort };
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const Q_MAX = 80;

/** The address's state: the path category wins over ?category=. Null when the category is not a slug (the neutral page). */
export function parseQuery(params: URLSearchParams, pathCategory = ""): CatalogQuery | null {
  let category = pathCategory || params.get("category") || "all";
  try { category = decodeURIComponent(category); } catch { return null; }
  if (!SLUG.test(category)) return null;
  const sort = params.get("sort") ?? "";
  const q = (params.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, Q_MAX);
  return { category, q, sort: (PIC_SORTS as readonly string[]).includes(sort) ? (sort as PicSort) : "featured" };
}

/** The address for a state: /dashboard/products/ for All, /dashboard/products/category/<slug>/ otherwise; q and sort only when set. */
export function catalogHref(category: string, q = "", sort: PicSort = "featured"): string {
  const base = category === "all" ? PRODUCTS_PATH : `${PRODUCTS_PATH}category/${encodeURIComponent(category)}/`;
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (sort !== "featured") p.set("sort", sort);
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}
export const productHref = (slug: string): string => `${PRODUCTS_PATH}${encodeURIComponent(slug)}/`;

const P = (d: string): Markup => safe(d);
/** The fixed icon set of the contract, drawn inline (same stroke style as the dashboard's icons). */
const ICONS: Record<PicIcon, Markup> = {
  leaf: P('<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-5 6-8 10-10"/>'),
  sparkle: P('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>'),
  cup: P('<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 10h2a2 2 0 0 1 0 4h-2"/><path d="M9 3v2M13 3v2"/>'),
  heart: P('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.600-7 10-7 10z"/>'),
  info: P('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  shield: P('<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>'),
  drop: P('<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'),
  kidney: P('<path d="M14 4c-3 0-5 2-5 5 0 2 1 3 1 5s-1 4-4 4c2 2 7 2 10-1s3-8 1-10c-.5-.6-1.600-3-3-3z"/>'),
  pulse: P('<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
  gut: P('<path d="M8 4h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h8a3 3 0 0 1 0 4H8"/>'),
  microscope: P('<path d="M9 3l4 2-3 7-4-2z"/><path d="M12 11a5 5 0 0 1 0 9H6M5 20h12"/>'),
  chat: P('<path d="M4 5h16v11H9l-5 4z"/>'),
  board: P('<path d="M4 4h16v11H4zM12 15v5M8 20h8"/>'),
  image: P('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.500"/><path d="M21 16l-5-5-9 9"/>'),
  "shield-check": P('<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
};
const icon = (name: PicIcon): Markup => html`<svg class="pic-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
/** The member Home's leaf decoration (member-home.ts DECO), copied so the Home is untouched. */
const DECO: Markup = html`<svg class="pic-deco" viewBox="0 0 260 150" fill="none" aria-hidden="true" focusable="false">
  <path d="M258 6C200 22 150 56 120 104" stroke="#8CC63F" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>
  <path d="M234 14c-16 2-34 12-42 30 18 0 36-10 42-30z" fill="#CFE8B8" opacity=".7"/>
  <path d="M206 34c-18 4-34 18-38 38 20-2 36-16 38-38z" fill="#B7DC96" opacity=".6"/>
  <path d="M176 62c-16 6-28 20-30 38 18-4 30-18 30-38z" fill="#CFE8B8" opacity=".75"/>
  <path d="M252 30c-8 10-10 26-4 40 10-8 12-26 4-40z" fill="#B7DC96" opacity=".5"/>
</svg>`;
const SEARCH: Markup = html`<svg class="pic-ico pic-search-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`;
const ARROW: Markup = html`<svg class="pic-ico pic-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

function imageOf(i: PicImage | null): { src: string; alt: string } | null {
  const src = i ? safeImage(i.url) : "";
  return src && i ? { src, alt: i.alt } : null;
}

function categoryEntry(c: PicCategory, selected: string, q: string, sort: PicSort): Markup {
  const on = c.slug === selected;
  return html`<li><a class="pic-cat${on ? " is-on" : ""}" href="${catalogHref(c.slug, q, sort)}" data-category="${c.slug}"${on ? html` aria-current="page"` : ""}>${icon(c.icon)}<span class="pic-cat-name">${c.name}</span><span class="pic-cat-n">(${c.count})</span></a></li>`;
}

function banner(b: PicBanner | null): Markup {
  if (!b) return html``;
  const img = imageOf(b.image);
  return html`<section class="pic-banner" aria-label="${b.title}">
  ${img ? html`<img class="pic-banner-img" src="${img.src}" alt="" loading="eager">` : ""}
  <div class="pic-banner-ov"></div>
  <span class="pic-banner-ic" aria-hidden="true">${icon(b.icon)}</span>
  <div class="pic-banner-tx"><h2>${b.title}</h2>${b.description ? html`<p>${b.description}</p>` : ""}</div>
</section>`;
}

/** One product card: the whole card is a link; "View Product Info" sits at the bottom. */
function productCard(p: PicProduct): Markup {
  const img = imageOf(p.image);
  const sub = [p.packaging, p.variant_label].filter(Boolean);
  return html`<li class="pic-li"><a class="pic-pcard pic-card" href="${productHref(p.slug)}" data-product="${p.slug}">
  <span class="pic-pimg">${img ? html`<img src="${img.src}" alt="${img.alt}" loading="lazy">` : html`<span class="pic-pimg-ph" aria-hidden="true">${icon("image")}</span>`}
    ${p.badge ? html`<span class="pic-badge pic-pbadge" data-badge="${p.badge}">${BADGE_LABELS[p.badge]}</span>` : ""}</span>
  <span class="pic-pbody">
    ${p.is_sample ? html`<span class="pic-badge pic-badge-sample" data-sample>${SAMPLE_BADGE}</span>` : ""}
    <h3 class="pic-pname">${p.name}</h3>
    ${sub.length ? html`<span class="pic-pvar">${sub.join(" · ")}</span>` : ""}
    ${p.short_description ? html`<span class="pic-pdesc">${p.short_description}</span>` : ""}
    <span class="pic-btn pic-pbtn">View Product Info ${ARROW}</span>
  </span>
</a></li>`;
}

function sortControl(sort: PicSort): Markup {
  return html`<div class="pic-sort"><label for="pic-sort">Sort by:</label>
<select id="pic-sort" name="sort" form="pic-form" data-pk-select data-pk-select-nofilter data-placeholder="Featured" data-pic-sort>${PIC_SORTS.map((s) => html`<option value="${s}"${s === sort ? html` selected` : ""}>${SORT_LABELS[s]}</option>`)}</select>
<noscript><button class="pic-btn" type="submit" form="pic-form">Apply</button></noscript></div>`;
}

function header(query: CatalogQuery): Markup {
  return html`<header class="pic-head">${DECO}
  <div class="pic-head-tx"><a class="pic-eyebrow" href="${PRODUCTS_PATH}">Products</a><h1 class="pic-h1">${PIC_TITLE}</h1><p class="pic-sub">${PIC_SUBTITLE}</p></div>
  <form class="pic-search" id="pic-form" role="search" method="get" action="${catalogHref(query.category)}">
    <label class="pic-sr" for="pic-q">Search products</label>${SEARCH}
    <input id="pic-q" class="pic-q" type="search" name="q" value="${query.q}" placeholder="${PIC_SEARCH_PLACEHOLDER}" maxlength="${Q_MAX}" autocomplete="off" enterkeyhint="search">
  </form>
</header>`;
}

function page(inner: Markup, state: string): Markup {
  return html`<div class="pd md-plain pic pic-page" data-md-page="products-pic" data-pic-state="${state}">${inner}</div>`;
}

/** The loaded catalog: no products at all, a filter with no match, or the grid. */
export function catalogContent(c: PicCatalog, query: CatalogQuery): Markup {
  const selected = c.categories.find((k) => k.slug === c.selected) ?? c.categories.find((k) => k.slug === query.category);
  const name = selected?.name ?? "All Products";
  const empty = c.products.length === 0;
  const bare = empty && !query.q && c.categories.length === 0;
  const state = bare ? "empty-catalog" : empty ? "empty" : "ok";
  const cats = html`<nav class="pic-cats pic-card" aria-label="Product Categories"><h2 class="pic-cats-h">Product Categories</h2><ul class="pic-cat-list">${c.categories.map((k) => categoryEntry(k, c.selected, query.q, query.sort))}</ul></nav>`;
  const main = bare
    ? html`<p class="pic-empty pic-card" data-pic-empty>${NO_CATALOG}</p>`
    : html`${banner(c.banner)}
  <div class="pic-listhead"><h2 class="pic-listh" id="pic-list-h">${query.q ? html`Results for “${query.q}” in ${name} (${c.total})` : html`Products in ${name} (${c.total})`}</h2>${sortControl(query.sort)}</div>
  ${empty
    ? html`<div class="pic-empty pic-card" data-pic-empty><p>${NO_PRODUCTS}</p>${query.q || query.sort !== "featured" ? html`<a class="pic-btn" href="${catalogHref(query.category)}">Clear search</a>` : ""}</div>`
    : html`<ul class="pic-grid" aria-labelledby="pic-list-h">${c.products.map(productCard)}</ul>`}`;
  return page(html`${header(query)}<div class="pic-layout">${bare ? "" : cats}<section class="pic-main" aria-live="polite">${main}</section></div>`, state);
}

/** The catalog could not be read: the page frame and a try-again card. */
export function errorContent(query: CatalogQuery): Markup {
  return page(html`${header(query)}<div class="pic-layout"><section class="pic-main"><div class="pic-empty pic-card" role="alert" data-pic-error><p>${LOAD_ERROR}</p><a class="pic-btn pic-btn-solid" href="${catalogHref(query.category, query.q, query.sort)}">Try again</a></div></section></div>`, "error");
}
