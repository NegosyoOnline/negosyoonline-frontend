/* The member Product education pages (ClickUp z8uq9mn2c9; design z8uq9mn1r6 @bd9862d): /dashboard/products/ (the index) and
   /dashboard/products/<id>/ (one article). Plain markup, no script: the category chips are links, and every piece of owner text goes
   through the html helper (escaped); a body is only heading, text and picture blocks, never HTML. The one action is the App call to action
   (shop-app-notice.ts words, app-links.ts buttons); there is no price, basket or order button. */
import { html, type Markup } from "../../lib/html.ts";
import type { Article, ArticleCard, Block } from "../../lib/education-api.ts";
import { appButtons, type AppLinkInput } from "./app-links.ts";
import { APP_NOTICE, APP_NOTICE_TEXT } from "./shop-app-notice.ts";
import { safeImage } from "./shop-shell.ts";

export const PRODUCTS_PATH = "/dashboard/products/";
export const EDU_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const EDU_TITLE = "Products";
export const EDU_INTRO = "Learn what each Santé product is, what it is for and how to use it.";
export const NO_ARTICLES = "No articles yet. They will appear here.";
export const NO_ARTICLES_IN_CATEGORY = "No articles in this category yet. They will appear here.";

/** The store's four fixed categories, in the design's order. */
export const CATEGORIES: readonly { value: string; label: string }[] = [
  { value: "barley", label: "Santé Barley" },
  { value: "drinks", label: "Santé Special Drinks" },
  { value: "essentials", label: "Santé Essentials" },
  { value: "beauty", label: "Santé Beauty" },
];
export const categoryLabel = (value: string): string => CATEGORIES.find((c) => c.value === value)?.label ?? "";
/** The category of the address (?category=), or "" for All. */
export const categoryOf = (value: string | null): string => (CATEGORIES.some((c) => c.value === value) ? (value as string) : "");

export const articleHref = (id: string): string => `${PRODUCTS_PATH}${encodeURIComponent(id)}/`;

const PHONE: Markup = html`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>`;
const BACK: Markup = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;

const dateFormat = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" });
/** "Updated Dec 1, 2026", or "" when the time cannot be read. */
export function updatedText(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : `Updated ${dateFormat.format(new Date(t))}`;
}

/** The App call to action. With no app link set the two buttons are not drawn (the words stay). */
export function cta(appUrl: AppLinkInput, extra = ""): Markup {
  return html`<section class="pe-cta${extra ? ` ${extra}` : ""}" data-sf-app-notice aria-label="${APP_NOTICE}">
  <span class="pe-cta-ic" aria-hidden="true">${PHONE}</span>
  <div class="pe-cta-tx"><strong>${APP_NOTICE}</strong><p>${APP_NOTICE_TEXT}</p></div>
  <div class="pe-cta-btns">${appButtons(appUrl, "btn md-app-btn")}</div>
</section>`;
}

function articleCard(a: ArticleCard): Markup {
  const image = safeImage(a.cover_url);
  return html`<a class="tr-card tr-cc" href="${articleHref(a.id)}" data-article="${a.id}">
  <div class="tr-thumb">${image ? html`<img src="${image}" alt="" loading="lazy">` : ""}</div>
  <div class="tr-cc-bd">
    <p class="pe-product">${a.product.name}</p>
    <h3 class="tr-card-title">${a.title}</h3>
    ${a.summary ? html`<p class="tr-card-desc">${a.summary}</p>` : ""}
    <span class="tr-btn tr-btn-go tr-btn-full">Read</span>
  </div>
</a>`;
}

function chips(active: string): Markup {
  const link = (value: string, label: string) =>
    html`<li><a class="pe-chip" href="${value ? `${PRODUCTS_PATH}?category=${value}` : PRODUCTS_PATH}"${active === value ? html` aria-current="true"` : ""}>${label}</a></li>`;
  return html`<ul class="pe-chips" aria-label="Filter by category">${link("", "All")}${CATEGORIES.map((c) => link(c.value, c.label))}</ul>`;
}

/** /dashboard/products/: the index. No published articles at all: the intro and the App call to action only. */
export function indexContent(articles: ArticleCard[], category: string, appUrl: AppLinkInput): Markup {
  const shown = category ? articles.filter((a) => a.product.category === category) : articles;
  const head = html`<header class="tr-ph"><h1>${EDU_TITLE}</h1><p class="pe-intro">${EDU_INTRO}</p></header>${cta(appUrl)}`;
  if (articles.length === 0) return html`<div class="pd md-plain tr-page pe-page" data-md-page="products-education">${head}</div>`;
  return html`<div class="pd md-plain tr-page pe-page" data-md-page="products-education">
  ${head}
  ${chips(category)}
  ${shown.length ? html`<div class="tr-grid pe-grid">${shown.map(articleCard)}</div>` : html`<p class="md-card" data-pe-empty>${NO_ARTICLES_IN_CATEGORY}</p>`}
</div>`;
}

/** A text block: paragraphs at blank lines, a line break at a single newline. Escaped, never HTML. */
function paragraphs(text: string): Markup {
  return html`${text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => html`<p>${p.split("\n").map((line, i) => (i ? html`<br>${line}` : html`${line}`))}</p>`)}`;
}

function blockMarkup(b: Block, headingId: (i: number) => string, i: number): Markup {
  if (b.type === "heading") return html`<h2 id="${headingId(i)}">${b.text}</h2>`;
  if (b.type === "text") return paragraphs(b.text);
  const image = safeImage(b.image_url);
  if (!image) return html``;
  return html`<figure><img src="${image}" alt="${b.alt}" loading="lazy">${b.caption ? html`<figcaption>${b.caption}</figcaption>` : ""}</figure>`;
}

/** /dashboard/products/<id>/: one article, with the others after it. */
export function articleContent(a: Article, more: ArticleCard[], appUrl: AppLinkInput): Markup {
  const cover = safeImage(a.cover_url);
  const id = (i: number): string => `h-${i + 1}`;
  const headings = a.body.flatMap((b, i) => (b.type === "heading" ? [{ id: id(i), text: b.text }] : []));
  const category = categoryLabel(a.product.category);
  const updated = updatedText(a.updated_at);
  return html`<div class="pd md-plain tr-page pe-page" data-md-page="products-article">
  <a class="pe-back" href="${PRODUCTS_PATH}">${BACK}All products</a>
  <div class="pe-layout">
    <article class="pe-article" aria-labelledby="pe-title">
      <header class="pe-head">
        <p class="pe-product">${a.product.name}${category ? html` &middot; ${category}` : ""}</p>
        <h1 id="pe-title">${a.title}</h1>
        ${updated ? html`<p class="pe-by">${updated}</p>` : ""}
      </header>
      ${cover ? html`<img class="pe-cover" src="${cover}" alt="">` : ""}
      ${a.summary ? html`<p class="pe-summary">${a.summary}</p>` : ""}
      <div class="pe-body">${a.body.map((b, i) => blockMarkup(b, id, i))}</div>
      ${cta(appUrl, "pe-cta-end")}
    </article>
    <aside class="pe-aside" aria-label="Order and contents">
      ${cta(appUrl, "pe-cta-side")}
      ${headings.length ? html`<nav class="pe-toc" aria-label="On this page"><h3>On this page</h3><ol>${headings.map((h) => html`<li><a href="#${h.id}">${h.text}</a></li>`)}</ol></nav>` : ""}
    </aside>
  </div>
  ${more.length ? html`<section class="pe-more" aria-labelledby="pe-more-h"><h2 id="pe-more-h">More articles</h2><div class="tr-grid pe-grid">${more.map(articleCard)}</div></section>` : ""}
</div>`;
}
