/* The pages under a product (ClickUp z8uq9mq1uk): the health topic in the product's context (/wellness/<topic>/, sections A to K as present),
   the full research list (/research/) and one Distributor's Corner module (/distributor/<module>/). Same rules as pic-detail.ts: every
   section is drawn only when the answer has it; text is escaped; no price, basket or order control. */
import { html, type Markup } from "../../lib/html.ts";
import type { ModuleData, ResearchPage, ResearchQuery, TopicDetail } from "../../lib/pic-detail-api.ts";
import { NO_ACCESS, humanize, PRODUCTS_PATH, blocksMarkup, crumbs, moduleHref, productHref, categoryHref, researchCardMarkup, researchHref, safeLink, tileLabel, topicHref } from "./pic-detail.ts";
import { picIcon } from "./pic-detail-icons.ts";
import { safeImage } from "./shop-shell.ts";

const SCOPE_NAME: Record<string, string> = {
  finished_product: "the finished Santé product", ingredient: "a specific ingredient", nutrient: "a nutrient", plant_source: "the plant source",
  different_formulation: "a different formulation", general: "the general topic",
};
const wrap = (kind: string, body: Markup): Markup => html`<div class="pd md-plain pic pic-page pic-sub-page" data-md-page="${kind}">${body}</div>`;
const section = (id: string, heading: string, body: Markup): Markup => html`<section class="pic-card" aria-labelledby="${id}"><h2 id="${id}">${heading}</h2>${body}</section>`;
const bullets = (items: string[]): Markup => html`<ul>${items.map((i) => html`<li>${i}</li>`)}</ul>`;
const paragraphs = (text: string): Markup => html`${text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => html`<p>${p}</p>`)}`;

/** /dashboard/products/<slug>/wellness/<topic>/. Lettering follows the spec: A to K, each only when the answer has it. */
export function topicContent(slug: string, t: TopicDetail): Markup {
  const talk = t.talking_guide && t.talking_guide.length ? t.talking_guide : null;
  const avoid = t.claims_to_avoid && t.claims_to_avoid.length ? t.claims_to_avoid : null;
  return wrap("pic-topic", html`
  ${crumbs([{ label: "Products", href: PRODUCTS_PATH }, ...(t.product.category ? [{ label: t.product.category.name, href: categoryHref(t.product.category.slug) }] : []), { label: t.product.name, href: productHref(slug) }, { label: t.topic.name }])}
  <header class="pic-topic-head"><span class="pic-topic-ic">${picIcon(t.topic.icon, 40)}</span><div><p class="pic-kicker">${t.product.name}</p><h1>${t.topic.name}</h1>
  <p class="pic-note">Educational information about nutrition and wellness. It is not medical advice and does not diagnose, treat, cure or prevent any condition.</p></div></header>
  <a class="pic-back" href="${productHref(slug)}">${picIcon("arrow", 16)}Back to ${t.product.name}</a>
  ${t.intro ? section("pic-t-a", "Introduction", paragraphs(t.intro)) : ""}
  ${t.why_it_matters ? section("pic-t-b", "Why it matters", paragraphs(t.why_it_matters)) : ""}
  ${t.nutrients.length ? section("pic-t-c", "Relevant nutrients and ingredients", html`<ul>${t.nutrients.map((n) => html`<li><strong>${n.name}</strong>${n.note ? html`: ${n.note}` : ""}</li>`)}</ul>`) : ""}
  ${t.research_says.length ? section("pic-t-d", "What the research says", html`<ul class="pic-says">${t.research_says.map((r) => html`<li>${r.text}${r.scope && SCOPE_NAME[r.scope] ? html` <span class="pic-scope pic-scope-${r.scope}">About ${SCOPE_NAME[r.scope]}</span>` : ""}</li>`)}</ul>`) : ""}
  ${t.evidence ? section("pic-t-e", "Evidence and limitations", html`
    ${t.evidence.types.length ? html`<p><strong>Types of evidence:</strong> ${t.evidence.types.map(humanize).join(", ")}</p>` : ""}
    ${t.evidence.limitations ? html`<p>${t.evidence.limitations}</p>` : ""}
    <p class="pic-note">${t.evidence.establishes_product_benefit ? "This evidence relates to the finished product." : "This evidence does not establish a benefit of the finished product."}</p>`) : ""}
  ${t.practical.length ? section("pic-t-f", "Practical wellness education", blocksMarkup(t.practical)) : ""}
  ${talk ? section("pic-t-g", "Distributor's talking guide", html`<ul class="pic-qa">${talk.map((g) => html`<li class="pic-qa-item"><h3>${g.q}</h3><p data-pic-copy-src>${g.a}</p><button type="button" class="pic-btn pic-btn-solid pic-btn-sm" data-pic-copy>${picIcon("copy", 16)}Copy Response</button></li>`)}</ul>`) : ""}
  ${t.precautions.length ? section("pic-t-h", "Important precautions", html`<p>Talk to a healthcare professional first if you have a medical condition, take medicine, are pregnant or breastfeeding.</p>${bullets(t.precautions)}`) : ""}
  ${avoid ? section("pic-t-i", "Claims to avoid", bullets(avoid)) : ""}
  ${t.references.length ? section("pic-t-j", "Scientific references", html`<div class="pic-res-list">${t.references.map(researchCardMarkup)}</div>`) : ""}
  ${t.related_topics.length ? section("pic-t-k", "Related topics", html`<ul class="pic-chips pic-chips-link">${t.related_topics.map((r) => html`<li><a href="${topicHref(slug, r.slug)}">${picIcon(r.icon, 16)}${r.name}</a></li>`)}</ul>`) : ""}
  `);
}

const FILTERS: { key: keyof ResearchPage["filters"]; param: keyof ResearchQuery; label: string }[] = [
  { key: "topics", param: "topic", label: "Health topic" }, { key: "ingredients", param: "ingredient", label: "Ingredient" }, { key: "years", param: "year", label: "Year" },
  { key: "study_types", param: "study_type", label: "Study type" }, { key: "scopes", param: "scope", label: "Evidence scope" },
];
const PAGE_SIZE = 10;

/** The research list (the contract's section 4, and the Distributor's Corner research module): filters only when there are enough records. */
export function researchList(slug: string, productName: string, r: ResearchPage, query: ResearchQuery, base: string): Markup {
  const anyFilter = FILTERS.some((f) => r.filters[f.key].length > 0) && (r.total > PAGE_SIZE || FILTERS.some((f) => query[f.param]));
  const pages = Math.max(1, Math.ceil(r.total / PAGE_SIZE));
  const qs = (page: number): string => {
    const u = new URLSearchParams();
    for (const f of FILTERS) { const v = query[f.param]; if (v) u.set(f.param, String(v)); }
    if (page > 1) u.set("page", String(page));
    const s = u.toString();
    return `${base}${s ? `?${s}` : ""}`;
  };
  return html`
  ${anyFilter ? html`<form class="pic-filters" method="get" action="${base}" aria-label="Filter research">${FILTERS.filter((f) => r.filters[f.key].length).map((f) => html`<label>${f.label}<select name="${f.param}"><option value="">All</option>${r.filters[f.key].map((o) => html`<option value="${o.value}"${String(query[f.param] ?? "") === o.value ? html` selected` : ""}>${f.key === "study_types" || f.key === "scopes" ? humanize(o.label) : o.label}</option>`)}</select></label>`)}<button class="pic-btn pic-btn-solid pic-btn-sm" type="submit">Apply</button></form>` : ""}
  ${r.publications.length ? html`<p class="pic-res-meta">${r.total} ${r.total === 1 ? "record" : "records"} for ${productName}</p><div class="pic-res-list">${r.publications.map(researchCardMarkup)}</div>` : html`<p class="pic-empty">No research records match.</p>`}
  ${pages > 1 ? html`<nav class="pic-pager" aria-label="Pages">${r.page > 1 ? html`<a class="pic-btn pic-btn-sm" href="${qs(r.page - 1)}">Previous</a>` : ""}<span>Page ${r.page} of ${pages}</span>${r.page < pages ? html`<a class="pic-btn pic-btn-sm" href="${qs(r.page + 1)}">Next</a>` : ""}</nav>` : ""}`;
}

export function researchContent(slug: string, productName: string, r: ResearchPage, query: ResearchQuery): Markup {
  return wrap("pic-research", html`
  ${crumbs([{ label: "Products", href: PRODUCTS_PATH }, { label: productName, href: productHref(slug) }, { label: "Science & Research" }])}
  <header class="pic-topic-head"><span class="pic-topic-ic">${picIcon("microscope", 40)}</span><div><p class="pic-kicker">${productName}</p><h1>Science &amp; Research</h1></div></header>
  <a class="pic-back" href="${productHref(slug)}?tab=research">${picIcon("arrow", 16)}Back to ${productName}</a>
  ${researchList(slug, productName, r, query, researchHref(slug))}`);
}

/** One Distributor's Corner module. */
export function moduleContent(slug: string, productName: string, d: ModuleData, query: ResearchQuery): Markup {
  const title = tileLabel(d.module);
  let body: Markup;
  if (d.module === "qa") {
    body = d.items.length ? html`<ul class="pic-qa">${d.items.map((i) => html`<li class="pic-card pic-qa-item"><h3>${i.question}</h3>
      <p data-pic-copy-src>${i.response}</p>
      ${i.explanation ? html`<p class="pic-note"><strong>For you, not the customer:</strong> ${i.explanation}</p>` : ""}
      ${i.topic || i.source ? html`<p class="pic-res-meta">${[i.topic, i.source ? `Source: ${i.source}` : ""].filter(Boolean).join(" · ")}</p>` : ""}
      <button type="button" class="pic-btn pic-btn-solid pic-btn-sm" data-pic-copy>${picIcon("copy", 16)}Copy Response</button></li>`)}</ul>` : empty();
  } else if (d.module === "guide") {
    body = d.sections.length ? html`${d.sections.map((s, i) => section(`pic-g-${i}`, s.title, blocksMarkup(s.blocks)))}` : empty();
  } else if (d.module === "research") {
    body = researchList(slug, productName, d.research, query, moduleHref(slug, "research"));
  } else if (d.module === "marketing") {
    body = d.items.length ? html`<ul class="pic-mk">${d.items.map((i) => {
      const thumb = i.thumb ? safeImage(i.thumb.url) : "";
      const dl = safeLink(i.download_url);
      const pv = safeLink(i.preview_url);
      return html`<li class="pic-card pic-mk-item">${thumb ? html`<img src="${thumb}" alt="${i.thumb?.alt ?? ""}" loading="lazy" decoding="async">` : html`<span class="pic-mk-ic">${picIcon("image", 28)}</span>`}
      <div><h3>${i.title}</h3>${i.description ? html`<p>${i.description}</p>` : ""}<p class="pic-res-meta">${[i.type, i.size_bytes > 0 ? `${Math.max(1, Math.round(i.size_bytes / 1024))} KB` : ""].filter(Boolean).join(" · ")}</p>
      ${i.copy_text ? html`<p data-pic-copy-src class="pic-copytext">${i.copy_text}</p>` : ""}
      <p class="pic-res-links">${pv ? html`<a class="pic-btn pic-btn-sm" href="${pv}" target="_blank" rel="noopener noreferrer">Preview<span class="pic-sr"> ${i.title}</span></a>` : ""}${dl ? html`<a class="pic-btn pic-btn-solid pic-btn-sm" href="${dl}" target="_blank" rel="noopener noreferrer">Download<span class="pic-sr"> ${i.title}</span></a>` : ""}${i.copy_text ? html`<button type="button" class="pic-btn pic-btn-sm pic-btn-outline" data-pic-copy>${picIcon("copy", 16)}Copy text</button>` : ""}</p></div></li>`;
    })}</ul>` : empty();
  } else {
    const groups: [string, string[]][] = [["Approved claims", d.approved], ["Recommended communication", d.recommended], ["Statements that need context", d.needs_context], ["Unsupported claims to avoid", d.avoid], ["Disclaimers", d.disclaimers]];
    const shown = groups.filter(([, items]) => items.length);
    body = shown.length ? html`${shown.map(([h, items], i) => section(`pic-c-${i}`, h, bullets(items)))}` : empty();
  }
  return wrap("pic-module", html`
  ${crumbs([{ label: "Products", href: PRODUCTS_PATH }, { label: productName, href: productHref(slug) }, { label: "Distributor's Corner", href: `${productHref(slug)}?tab=distributor` }, { label: title }])}
  <header class="pic-topic-head"><span class="pic-topic-ic">${picIcon("sparkle", 40)}</span><div><p class="pic-kicker">Distributor's Corner · ${productName}</p><h1>${title}</h1></div></header>
  <a class="pic-back" href="${productHref(slug)}?tab=distributor">${picIcon("arrow", 16)}Back to Distributor's Corner</a>
  ${body}`);
}
const empty = (): Markup => html`<p class="pic-empty">Nothing is published here yet.</p>`;

/** A module or section the member may not open (403). */
export const FILE_BUSY = "File not available right now";
/** The page for a restricted file that cannot be opened: refused for this account (403) or the file store is down (503). */
export function fileNoticeContent(kind: "forbidden" | "busy"): Markup {
  return wrap("pic-noaccess", html`
  ${crumbs([{ label: "Products", href: PRODUCTS_PATH }])}
  <section class="pic-card" role="alert"><h1>${kind === "forbidden" ? "Not available" : FILE_BUSY}</h1><p>${kind === "forbidden" ? NO_ACCESS : "Please try again in a little while."}</p><a class="pic-btn pic-btn-solid" href="${PRODUCTS_PATH}">Back to Products</a></section>`);
}

export function noAccessContent(slug: string): Markup {
  return wrap("pic-noaccess", html`
  ${crumbs([{ label: "Products", href: PRODUCTS_PATH }])}
  <section class="pic-card" role="alert"><h1>Not available</h1><p>${NO_ACCESS}</p><a class="pic-btn pic-btn-solid" href="${productHref(slug)}">Back to the product</a></section>`);
}
