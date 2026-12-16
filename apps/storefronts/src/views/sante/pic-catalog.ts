/* The member Product Information Center catalog (ClickUp z8uq9mq1uj, PIC FE-1; design Reference 2, global look Reference 1).
   Plain server-rendered markup: the category entries and cards are links, search and sort are one GET form (the sort is the house
   pk-select dropdown, submitted by js/pic-catalog.js; a <noscript> Apply button covers no script). Every piece of text goes through the html helper
   (escaped); images only through safeImage. No price, cart, quantity, stock or order control: orders go through the official site.
   PIC FE-5 (ClickUp z8uq9mq4uw, ruling PIC-CATALOG-PARTNERSHIP-LAYOUT): the page takes the Partnership layout through the PIC-local shell (pic-shell.ts): the hero card under the main menu,
   the product categories as the left menu, and one Media-Library-style card holding the filter row and the product grid. */
import { html, safe, type Markup } from "../../lib/html.ts";
import { PIC_SORTS, type PicTab, type PicTabCounts, type PicCatalog, type PicIcon, type PicImage, type PicProduct, type PicSort } from "../../lib/pic-api.ts";
import { safeImage } from "./format.ts";
import { SHELL_ICONS, filterRow, shellCard, shellFrame, shellHero, shellMenu } from "./pic-shell.ts";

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

export const TAB_LABELS: Record<PicTab, string> = { sante: "Santé products", partner: "Partner brands" };
export const PARTNER_LABEL = "Partner brand";
export type CatalogQuery = { category: string; q: string; sort: PicSort; tab: PicTab };
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const Q_MAX = 80;

/** The address's state: the path category wins over ?category=. Null when the category is not a slug (the neutral page). */
export function parseQuery(params: URLSearchParams, pathCategory = ""): CatalogQuery | null {
  let category = pathCategory || params.get("category") || "all";
  try { category = decodeURIComponent(category); } catch { return null; }
  if (!SLUG.test(category)) return null;
  const sort = params.get("sort") ?? "";
  const q = (params.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, Q_MAX);
  const tab: PicTab = params.get("tab") === "partner" ? "partner" : "sante"; // ?tab=partner; absent or anything else is Santé products
  return { category, q, sort: (PIC_SORTS as readonly string[]).includes(sort) ? (sort as PicSort) : "featured", tab };
}

/** The address for a state: /dashboard/products/ for All, /dashboard/products/category/<slug>/ otherwise; tab (partner only), q and sort only when set. */
export function catalogHref(category: string, q = "", sort: PicSort = "featured", tab: PicTab = "sante"): string {
  const base = category === "all" ? PRODUCTS_PATH : `${PRODUCTS_PATH}category/${encodeURIComponent(category)}/`;
  const p = new URLSearchParams();
  if (tab === "partner") p.set("tab", tab);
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
const ARROW: Markup = html`<svg class="pic-ico pic-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

function imageOf(i: PicImage | null): { src: string; alt: string } | null {
  const src = i ? safeImage(i.url) : "";
  return src && i ? { src, alt: i.alt } : null;
}

/** The hero: the selected category's banner (title, line, image); All, or a category with no banner, gets the general hero. No image is a plain green hero. */
function hero(c: PicCatalog, name: string): Markup {
  const b = c.banner;
  const general = !b && c.selected === "all";
  const img = b ? imageOf(b.image) : null;
  return shellHero({ title: b?.title ?? (general ? PIC_TITLE : name), line: b ? b.description : general ? PIC_SUBTITLE : "", image: img, icon: icon(b?.icon ?? "leaf") });
}

/** The Partnership menu: every category the catalog lists (All Products first), with its count; the search and sort stay in the links. */
function menu(c: PicCatalog, query: CatalogQuery): Markup | null {
  if (c.categories.length === 0) return null;
  return shellMenu("Product Categories", c.categories.map((k) => ({
    href: catalogHref(k.slug, query.q, query.sort, query.tab), label: k.name, count: k.count, active: k.slug === c.selected,
    icon: icon(k.icon), attrs: html` data-category="${k.slug}"`,
  })));
}

/** One product card: the whole card is a link; "View Product Info" sits at the bottom. */
function productCard(p: PicProduct): Markup {
  const img = imageOf(p.image);
  const sub = [p.packaging, p.variant_label].filter(Boolean);
  const g = p.group; // a display group (contract v1): the card is the group's, linking to its representative variant; the cue says what can be chosen inside
  return html`<li class="pic-li"><a class="pic-pcard pic-card" href="${productHref(p.slug)}" data-product="${p.slug}"${g ? html` data-group="${g.slug}"` : ""}>
  <span class="pic-pimg">${img ? html`<img src="${img.src}" alt="${img.alt}" loading="lazy">` : html`<span class="pic-pimg-ph" aria-hidden="true">${icon("image")}</span>`}
    ${p.badge ? html`<span class="pic-badge pic-pbadge" data-badge="${p.badge}">${BADGE_LABELS[p.badge]}</span>` : ""}</span>
  <span class="pic-pbody">
    ${p.partner_brand ? html`<span class="pic-badge pic-partner" data-partner-brand>${PARTNER_LABEL}</span>` : ""}
    ${p.is_sample ? html`<span class="pic-badge pic-badge-sample" data-sample>${SAMPLE_BADGE}</span>` : ""}
    <h3 class="pic-pname">${p.name}</h3>
    ${g && g.cue ? html`<span class="pic-pvar pic-pcue" data-pic-cue>${g.cue}</span>` : sub.length ? html`<span class="pic-pvar">${sub.join(" · ")}</span>` : ""}
    ${p.short_description ? html`<span class="pic-pdesc">${p.short_description}</span>` : ""}
    <span class="pic-btn pic-pbtn">View Product Info ${ARROW}</span>
  </span>
</a></li>`;
}

const SORT_OPTIONS = PIC_SORTS.map((v) => ({ value: v, label: SORT_LABELS[v] }));
const filters = (query: CatalogQuery): Markup => filterRow({
  formId: "pic-form", action: catalogHref(query.category), hidden: query.tab === "partner" ? { tab: "partner" } : undefined,
  search: { value: query.q, placeholder: PIC_SEARCH_PLACEHOLDER, max: Q_MAX, label: "Search products" },
  sort: { value: query.sort, options: SORT_OPTIONS, label: "Sort by" },
});
/** The tab switch (PIC-PARTNER-BRANDS): a full-width two-option row of plain links (works without script), directly above the search and sort. The open tab is aria-current.
    Switching keeps the search and sort and goes to All Products (the categories differ per tab). `counts` is null when the catalog could not be read (no numbers then). */
export function tabSwitch(query: CatalogQuery, counts: PicTabCounts | null): Markup {
  const one = (t: PicTab): Markup => html`<a class="pic-switch-opt${query.tab === t ? " is-on" : ""}" href="${catalogHref("all", query.q, query.sort, t)}"${query.tab === t ? html` aria-current="page"` : ""} data-pic-tab="${t}">${counts ? `${TAB_LABELS[t]} (${counts[t]})` : TAB_LABELS[t]}</a>`;
  return html`<nav class="pic-switch" aria-label="Product list" data-pic-switch>${one("sante")}${one("partner")}</nav>`;
}

/** The Products card: the green head, the tab switch, the filter row, then the body (the count line and the grid, or a message). */
const productsCard = (query: CatalogQuery, body: Markup, counts: PicTabCounts | null = null): Markup => shellCard(SHELL_ICONS.products, "Products", "", html`<div class="ml-page pic-card-body" data-pic-card>${tabSwitch(query, counts)}${filters(query)}<section class="pic-main" aria-live="polite">${body}</section></div>`);

/** The loaded catalog: no products at all, a filter with no match, or the grid. */
export function catalogContent(c: PicCatalog, query: CatalogQuery): Markup {
  const selected = c.categories.find((k) => k.slug === c.selected) ?? c.categories.find((k) => k.slug === query.category);
  const name = selected?.name ?? "All Products";
  const empty = c.products.length === 0;
  const bare = empty && !query.q && c.categories.length === 0;
  const state = bare ? "empty-catalog" : empty ? "empty" : "ok";
  const body = bare
    ? html`<p class="pic-empty" data-pic-empty>${NO_CATALOG}</p>`
    : html`<h2 class="pic-listh" id="pic-list-h">${query.q ? html`Results for “${query.q}” in ${name} (${c.total})` : html`Products in ${name} (${c.total})`}</h2>
  ${empty
    ? html`<div class="pic-empty" data-pic-empty><p>${NO_PRODUCTS}</p>${query.q || query.sort !== "featured" ? html`<a class="pic-btn" href="${catalogHref(query.category, "", "featured", query.tab)}">Clear search</a>` : ""}</div>`
    : html`<ul class="pic-grid" aria-labelledby="pic-list-h">${c.products.map(productCard)}</ul>`}`;
  return shellFrame({ page: "products-pic", state, hero: hero(c, name), menu: menu(c, query), body: productsCard(query, body, c.tabs) });
}

/** The catalog could not be read: the frame (the general hero, no menu) and a try-again card. */
export function errorContent(query: CatalogQuery): Markup {
  const body = html`<div class="pic-empty" role="alert" data-pic-error><p>${LOAD_ERROR}</p><a class="pic-btn pic-btn-solid" href="${catalogHref(query.category, query.q, query.sort, query.tab)}">Try again</a></div>`;
  return shellFrame({ page: "products-pic", state: "error", hero: shellHero({ title: PIC_TITLE, line: PIC_SUBTITLE, image: null, icon: icon("leaf") }), menu: null, body: productsCard(query, body) });
}
