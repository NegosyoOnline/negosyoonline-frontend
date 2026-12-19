/* The universal product detail page, /dashboard/products/<slug>/ (ClickUp z8uq9mq1uk, PIC FE-2; design Reference 3 inside Reference 1's chrome).
   Plain markup built from the contract's answer; every section is conditional (a section with nothing to show, and its tab, is not drawn).
   All panels are server-drawn; js/pic-detail.js only switches them (and keeps ?tab= and the history in step), runs the gallery, Share, the
   Download Resources dialog and Copy. With no script the tabs are links to ?tab=<id> and the page works as plain navigation.
   No price, basket, stock or internal order control: the one order action is the official-website button (disabled when the backend
   gives no allowed address). Owner text goes through the html helper (escaped); a long text is blocks, never HTML. */
import { html, type Markup } from "../../lib/html.ts";
import type { Detail, Download, Ingredient, NutritionRow, ResearchCard, Step, Topic, TextBlock, Video } from "../../lib/pic-detail-api.ts";
import { NO_APP_LINKS, type AppLinks } from "./app-links.ts";
import { picIcon } from "./pic-detail-icons.ts";
import { localMediaOrigin } from "../../lib/local-media.ts";
import { safeImage } from "./format.ts";
import { embedUrl as lessonEmbedUrl } from "./training.ts";
import { variantPlan, type VariantPlan } from "../../lib/pic-variants.ts";
import { mediaLibrary, PAGE_SIZE as MEDIA_PAGE_SIZE, type Filters as MediaFilters, type MediaWhere } from "./media.ts";
import { productMediaView } from "../../lib/pic-media.ts";
import { SHOP_LABEL, shopUrl } from "../../lib/pic-shop.ts";
import { SHOP_PATH } from "./member.ts";

export const PRODUCTS_PATH = "/dashboard/products/";
export const PIC_SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export const ORDER_LABEL = "Order in the Santé Mobile App";
/** The website-order wording kept with the ORDER-LINK-FROM-SKU code below, unused since ORDER-BUTTON-TO-MOBILE-APP (Coach Ed 2026-12-08). */
export const ORDER_LABEL_WEB = "Order on Santé Official Website";
export const ORDER_NOTE_APP = "Orders are placed in the Santé Mobile App.";
/** AFFILIATE-MENU-FIX-1 (Coach Ed, 2026-12-20): a legacy affiliate is not a Santé member, so the one order action is the TWC Affiliate Shop (never the Santé app, never the Santé shop link). The Shop page has no stable per-product address, so it links to the Shop page. */
export const AFFILIATE_ORDER_LABEL = "Order in the Shop";
export const AFFILIATE_ORDER_NOTE = "Order through your TWC Affiliate Shop.";
export const ORDER_NOTE_ON = "Orders are processed through the official Santé website.";
/** Where a member adds their own Santé referral code: the Account settings page, card id "sante-ref" (ruling SANTE-REF-IN-ACCOUNT-SETTINGS, confirmed by the SANTE Supervisor). */
export const REF_SETTINGS_PATH = "/dashboard/account/#sante-ref";
export const REF_HINT = "Add your Santé referral code in Account settings";
export const ORDER_NOTE_OFF = "Ordering link coming soon. Orders are processed through the official Santé website.";
export const SAMPLE_BADGE = "Development sample: not verified";
export const HEALTH_INTRO = "Explore the nutritional properties of this product and its relevance to different areas of health and wellness.";
export const RESEARCH_INTRO = "Explore published research, nutritional science and available evidence related to this product and its ingredients.";
export const CORNER_INTRO = "Tools and resources to help you present, explain and promote this product with confidence.";
export const PARTNER_LABEL = "Partner brand";
/** Info-only products (PIC-PARTNER-BRANDS) have no PIM content yet: the Nutrition Facts and How to Use tabs say so instead of being hidden. */
export const DETAILS_SOON = "Details coming soon";
export const NO_ACCESS = "This section is not available for your account.";

export const productHref = (slug: string): string => `${PRODUCTS_PATH}${encodeURIComponent(slug)}/`;
export const topicHref = (slug: string, topic: string): string => `${productHref(slug)}wellness/${encodeURIComponent(topic)}/`;
export const moduleHref = (slug: string, module: string): string => `${productHref(slug)}distributor/${module}/`;
export const categoryHref = (slug: string): string => `${PRODUCTS_PATH}category/${encodeURIComponent(slug)}/`;
export const researchHref = (slug: string): string => `${productHref(slug)}research/`;

/** A link the page may print: https only (or a path of this site). Anything else is dropped, never rewritten. */
export function safeLink(url: string): string {
  if (/^https:\/\/[^\s"'<>]+$/i.test(url)) return url;
  if (/^\/(?!\/)[^\s"'<>]*$/.test(url)) return url;
  const local = localMediaOrigin(); // local development only, as for photos (safeImage)
  if (local && url.startsWith(`${local}/`) && /^[^\s"'<>]+$/.test(url)) return url;
  return "";
}
export const ORDER_HOST = "partner.mysante.com";
export const ORDER_REF = /^[A-Za-z0-9_=-]{1,64}$/;
/** The official order address (ruling PIC-ORDER-DOMAIN): https, host exactly partner.mysante.com, no userinfo, no port, no cart= parameter.
    The backend adds the member's own Santé referral code as ref=<code> (ruling SANTE-REF-PER-MEMBER), so exactly one ref=<code> is allowed,
    where the code is 1 to 64 of letters, digits, _ = - (the backend's own rule; "=" may be sent as %3D). A repeated, empty or malformed ref, or any other-case
    spelling of the key (REF=, Ref=), is refused, as is cart= in any case unless it is exactly cart=premium (ruling ORDER-LINK-FROM-SKU). Anything else is "". */
export function orderUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { return ""; }
  if (u.protocol !== "https:" || u.hostname !== ORDER_HOST || u.username || u.password || u.port) return "";
  let refs = 0;
  for (const part of u.search.slice(1).split("&")) {
    const eq = part.indexOf("=");
    const key = (eq < 0 ? part : part.slice(0, eq)).toLowerCase();
    if (key === "cart" && part !== "cart=premium") return "";
    if (key !== "ref") continue;
    if (eq < 0 || part.slice(0, eq) !== "ref") return "";
    const val = part.slice(eq + 1); // the backend percent-encodes the code, so "=" arrives as %3D; every other escape is refused
    if (!/^(?:[A-Za-z0-9_=-]|%3[Dd])+$/.test(val) || !ORDER_REF.test(decodeURIComponent(val))) return "";
    if (++refs > 1) return "";
  }
  return /^[^\s"'<>]+$/.test(raw) ? u.toString() : "";
}
/** The citation links of a research card: a bare DOI or PubMed id becomes the official address; a full link must be https. */
function citeLinks(l: ResearchCard["links"]): { label: string; href: string }[] {
  const out: { label: string; href: string }[] = [];
  const doi = l.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim();
  if (doi && /^10\.\S+$/.test(doi)) out.push({ label: "DOI", href: `https://doi.org/${encodeURI(doi)}` });
  if (/^\d{1,10}$/.test(l.pubmed)) out.push({ label: "PubMed", href: `https://pubmed.ncbi.nlm.nih.gov/${l.pubmed}/` });
  const url = safeLink(l.url);
  if (url) out.push({ label: "View Original Study", href: url });
  const doc = safeLink(l.document);
  if (doc) out.push({ label: "Authorized PDF", href: doc });
  return out;
}

export type TabId = "overview" | "ingredients" | "usage" | "research" | "media" | "faqs";
const TAB_LABELS: Record<TabId, string> = {
  overview: "Overview", ingredients: "Nutrition Facts", usage: "How to Use", research: "Science & Research", media: "Media Library", faqs: "FAQs",
};
const TAB_ORDER: TabId[] = ["overview", "ingredients", "usage", "research", "media", "faqs"];

/** The steps that have something to draw: text, or a video with a valid Bunny address (a step whose only content is another host's video is dropped). */
function usageSteps(steps: Step[]): Step[] {
  return steps.filter((s) => s.title || s.text || (s.video && embedUrl(s.video.url)));
}

const hasNutritionContent = (p: Detail): boolean => !!p.nutrition_facts_image || !!p.ingredients && (p.ingredients.cards.length > 0 || !!p.ingredients.full_list || !!p.ingredients.nutrition || p.ingredients.dietary.length > 0);
const hasUsageContent = (p: Detail): boolean => !!p.usage && (usageSteps(p.usage.steps).length > 0 || !!p.usage.recommended || !!p.usage.storage || p.usage.precautions.length > 0);
/** The two "Details coming soon" tabs: only for an info_only product, whose empty tabs stay visible; every other product hides an empty tab as before. */
const soon = (p: Detail): boolean => p.info_only === true;

/** The tabs that have something to show, in the design's order. Overview is always there. */
export function visibleTabs(p: Detail): TabId[] {
  const has: Record<TabId, boolean> = {
    overview: true,
    ingredients: soon(p) || hasNutritionContent(p),
    usage: soon(p) || hasUsageContent(p),
    research: !!p.research && (p.research.publications.length > 0 || !!p.research.summary || p.research.count > 0),
    media: true,
    faqs: p.faqs.length > 0,
  };
  return TAB_ORDER.filter((t) => has[t]);
}
/** The tab of ?tab=: only a visible one, else Overview (a hidden or unknown tab never leaves an empty page). */
export function tabOf(p: Detail, value: string | null): TabId {
  const tabs = visibleTabs(p);
  const v = value === "nutrition" ? "ingredients" : value; // ?tab=nutrition is an alias of the Nutrition Facts tab
  return tabs.find((t) => t === v) ?? "overview";
}

/* ---- shared small parts ----------------------------------------------------------------------------------------- */

export function blocksMarkup(blocks: TextBlock[]): Markup {
  return html`${blocks.map((b) => (b.type === "h" ? html`<h3>${b.text}</h3>` : b.type === "list" ? html`<ul>${b.items.map((i) => html`<li>${i}</li>`)}</ul>` : html`<p>${b.text}</p>`))}`;
}
const sizeText = (bytes: number): string => (bytes <= 0 ? "" : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const imgTag = (i: { url: string; alt: string } | null, cls = "", lazy = true): Markup => {
  const src = i ? safeImage(i.url) : "";
  return src ? html`<img${cls ? html` class="${cls}"` : ""} src="${src}" alt="${i?.alt ?? ""}"${lazy ? html` loading="lazy"` : ""} decoding="async">` : html``;
};

/** Breadcrumbs: Products > category > this product; the last is the page ("aria-current"). The category links to the catalog filter. */
export function crumbs(items: { label: string; href?: string }[]): Markup {
  return html`<nav class="pic-crumbs" aria-label="Breadcrumb"><ol>${items.map((c, i) => (c.href
    ? html`<li><a href="${c.href}">${c.label}</a></li>`
    : html`<li><span${i === items.length - 1 ? html` aria-current="page"` : ""}>${c.label}</span></li>`))}</ol></nav>`;
}
function detailCrumbs(p: Detail): Markup {
  // a partner brand goes back to the Partner brands tab of the list (the product's own ?tab= is its page tab, so the list's tab is not carried on the card link)
  const back = p.partner_brand ? "?tab=partner" : "";
  const items: { label: string; href?: string }[] = [{ label: "Products", href: `${PRODUCTS_PATH}${back}` }];
  if (p.category.name) items.push({ label: p.category.name, href: p.category.slug ? `${categoryHref(p.category.slug)}${back}` : undefined });
  items.push({ label: p.group ? p.group.title : p.name });
  return crumbs(items);
}

/* ---- videos (spec 9.5, 12.1, 21.3) ------------------------------------------------------------------------------ */

/** The one origin this page may frame: the Bunny Stream embed host the Academy lesson player already uses (ruling BUNNY-ONLY-VIDEO, Coach Ed, Nov 21).
    next.config.ts adds exactly this origin to frame-src for /dashboard/products/ and nothing else. */
export const BUNNY_HOST = "https://iframe.mediadelivery.net";
export const INLINE_EMBED_HOSTS: readonly string[] = [BUNNY_HOST];

/** The Bunny Stream embed address of a video link (the Academy's own rule, training.ts embedUrl: iframe.mediadelivery.net /embed or /play/<library>/<video>),
    when its origin is in `hosts`; "" for anything else. YouTube, Vimeo and every other host are not videos here: they are dropped, never linked. */
export function embedUrl(raw: string, hosts: readonly string[] = INLINE_EMBED_HOSTS): string {
  const e = lessonEmbedUrl(raw);
  return e && new URL(e).origin === BUNNY_HOST && hosts.includes(BUNNY_HOST) ? e : "";
}

/** The featured video first (the first one flagged), else the first; the rest keep the API's order. */
export function orderVideos<T extends { featured: boolean }>(videos: T[]): { main: T; rest: T[] } | null {
  if (videos.length === 0) return null;
  const at = Math.max(0, videos.findIndex((v) => v.featured));
  return { main: videos[at], rest: videos.filter((_, i) => i !== at) };
}

/** Query the membership pack funnel adds to its hero video (pack-page.ts VIDEO_EMBED_URL), Coach Ed 2026-12-07 (PRODUCT-VIDEO-SAME-AS-PACK-FUNNEL):
    the autoplaying Overview video uses it as is (muted, no loop, inline); a click-to-play tile loads with sound (muted=false), still no loop. */
const FUNNEL_QUERY = { autoplay: "true", loop: "false", muted: "true", preload: "true", responsive: "true", playsinline: "true", disableIosPlayer: "true" };
function funnelUrl(embed: string, over: Record<string, string> = {}): string {
  const u = new URL(embed);
  for (const [k, v] of Object.entries({ ...FUNNEL_QUERY, ...over })) u.searchParams.set(k, v);
  return u.toString();
}
/** The funnel's play icon (pack-landing.ts, .pp-reel-icon), the same SVG. */
const FUNNEL_PLAY = html`<span class="pp-reel-icon"><svg viewBox="0 0 24 24" class="pp-reel-tri" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.2-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg></span>`;

/** The video frame, in the membership pack funnel's look (green round play button over a 16:9 rounded frame).
    autoplay: the Bunny iframe is in the page at load with the funnel's query (autoplays muted, no loop, no poster) and the button restarts it from 0:00 with sound
    (js/pic-detail.js, the funnel's player.js helper). Otherwise a click-to-play tile: nothing loads before a click, nothing autoplays; the link (the embed address,
    new tab) is what works without script and js/pic-detail.js loads the player in place with sound. A video with no valid Bunny address draws nothing. */
function playFrame(v: { title: string; url: string; poster: Video["poster"] }, autoplay = false): Markup {
  const embed = embedUrl(v.url);
  if (!embed) return html``;
  if (autoplay) {
    return html`<div class="pic-video-frame" data-pic-vframe data-pic-auto data-embed="${embed}" data-title="${v.title}"><iframe class="pic-video-iframe" referrerpolicy="strict-origin-when-cross-origin" src="${funnelUrl(embed)}" allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;" allowfullscreen="true" title="${v.title}"></iframe>
  <button type="button" data-pic-restart class="pp-reel-play pic-reel-btn" aria-label="Play video with sound">${FUNNEL_PLAY}</button></div>`;
  }
  const poster = v.poster && safeImage(v.poster.url) ? imgTag(v.poster, "pic-video-poster") : "";
  return html`<div class="pic-video-frame" data-pic-vframe data-embed="${embed}" data-title="${v.title}">${poster}
  <a class="pp-reel-play pic-video-play" href="${embed}" target="_blank" rel="noopener noreferrer" data-pic-play>${FUNNEL_PLAY}<span class="pic-sr">Play video: ${v.title}</span></a></div>`;
}

/** The transcript or captions text, expandable; blank lines separate paragraphs. */
function transcript(text: string): Markup {
  const paras = text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
  if (paras.length === 0) return html``;
  return html`<details class="pic-transcript"><summary>Transcript</summary><div class="pic-transcript-tx">${paras.map((t) => html`<p>${t}</p>`)}</div></details>`;
}

/** One video: the player tile, the title and description, the transcript. `compact` is the row of the "More videos" list; `level` is the heading level of the
    title (4 inside a usage step and a list row). Nothing for a video without a valid Bunny address. */
export function videoBlock(v: Video, opts: { compact?: boolean; level?: 3 | 4; hideTitle?: boolean; autoplay?: boolean } = {}): Markup {
  if (!embedUrl(v.url)) return html``;
  const compact = opts.compact === true;
  const title = (opts.level ?? 3) === 4 ? html`<h4 class="pic-video-title">${v.title}</h4>` : html`<h3 class="pic-video-title">${v.title}</h3>`;
  // ruling FEATURED-VIDEO-NO-CAPTION: the About card's video shows no visible title (the play link keeps it as its accessible name).
  const showTitle = opts.hideTitle !== true;
  const tx = html`${showTitle ? title : ""}${v.description ? html`<p>${v.description}</p>` : ""}${transcript(v.transcript)}`;
  const hasTx = showTitle || Boolean(v.description) || Boolean((v.transcript ?? "").trim());
  return html`<div class="pic-video${compact ? " pic-video-row" : ""}">
  ${playFrame(v, opts.autoplay === true)}
  ${hasTx ? html`<div class="pic-video-tx">${tx}</div>` : ""}
</div>`;
}

/** The extra videos under the overview (all but the one in the About card); nothing when there is only one. */
function moreVideos(p: Detail): Markup {
  const o = orderVideos(p.videos.filter((v) => embedUrl(v.url)));
  if (!o || o.rest.length === 0) return html``;
  return html`<section class="pic-card pic-edu" aria-labelledby="pic-edu-h">
  <h2 id="pic-edu-h" class="pic-edu-more">More videos</h2>
  <ul class="pic-edu-list">${o.rest.map((v) => html`<li>${videoBlock(v, { compact: true, level: 4 })}</li>`)}</ul>
</section>`;
}

/* ---- hero ------------------------------------------------------------------------------------------------------- */

type Shot = { video: false; url: string; alt: string } | { video: true; url: string; alt: string };
function gallery(p: Detail): Markup {
  const shots: Shot[] = p.gallery.flatMap((g): Shot[] => {
    if (g.kind === "video") { const url = embedUrl(g.url); return url ? [{ video: true, url, alt: g.alt || p.name }] : []; } // a video link is never an <img>; a non-Bunny one is dropped
    const url = safeImage(g.url);
    return url ? [{ video: false, url, alt: g.alt || p.name }] : [];
  });
  if (shots.length === 0) {
    return html`<div class="pic-gallery"><div class="pic-stage pic-stage-empty" role="img" aria-label="No product photo yet">${picIcon("image", 48)}<span>Photo coming soon</span></div></div>`;
  }
  const photo = shots.find((s) => !s.video);
  const videos = shots.filter((s) => s.video);
  const startsOnVideo = shots[0].video;
  return html`<div class="pic-gallery" data-pic-gallery>
  <div class="pic-stage">${photo ? html`<img src="${photo.url}" alt="${photo.alt}" decoding="async" data-pic-main${startsOnVideo ? html` hidden` : ""}>` : ""}
  ${videos.map((s, i) => html`<div class="pic-stage-video" data-pic-svideo="${i}"${startsOnVideo && i === 0 ? "" : html` hidden`}>${playFrame({ title: s.alt, url: s.url, poster: null })}</div>`)}</div>
  ${shots.length > 1 ? html`<ul class="pic-thumbs" aria-label="Product photos and videos">${shots.map((s, i) => (s.video
    ? html`<li><button type="button" class="pic-thumb pic-thumb-video" data-video="${videos.indexOf(s)}" aria-label="Play video ${videos.indexOf(s) + 1}: ${s.alt}" aria-pressed="${i === 0 ? "true" : "false"}">${picIcon("play", 24)}<span class="pic-thumb-tag">Video</span></button></li>`
    : html`<li><button type="button" class="pic-thumb" data-src="${s.url}" data-alt="${s.alt}" aria-label="Show photo ${i + 1} of ${shots.length}" aria-pressed="${i === 0 ? "true" : "false"}"><img src="${s.url}" alt="" loading="lazy" decoding="async"></button></li>`))}</ul>` : ""}
</div>`;
}

/** The member order button (ORDER-BUTTON-TO-MOBILE-APP): every order is placed in the Santé Mobile App. Android visitor: the intent:// link that opens the
    installed app (Play fallback); iPhone/iPad: the App Store link; anyone else: the single fallback link when set, else both store links. A platform
    link that is not set falls back to the single fallback, then to the store links; with no link at all only the helper line shows (no dead button). */
export function orderLinks(apps: AppLinks, userAgent: string): { href: string; label: string }[] {
  const one = (href: string) => (href ? [{ href, label: ORDER_LABEL }] : []);
  if (/Android/i.test(userAgent) && apps.android) return one(apps.android);
  if (/iPhone|iPad|iPod/i.test(userAgent) && apps.ios) return one(apps.ios);
  if (apps.fallback) return one(apps.fallback);
  return [...(apps.ios ? [{ href: apps.ios, label: `${ORDER_LABEL} (App Store)` }] : []), ...(apps.android ? [{ href: apps.android, label: `${ORDER_LABEL} (Google Play)` }] : [])];
}

export function affiliateOrderButton(): Markup {
  return html`<div class="pic-order-wrap" data-pic-order data-pic-affiliate-order>
  <a class="pic-order" href="${SHOP_PATH}">${AFFILIATE_ORDER_LABEL}</a>
  <p class="pic-order-note">${AFFILIATE_ORDER_NOTE}</p>
</div>`;
}

export function orderButton(_p: Detail, apps: AppLinks = NO_APP_LINKS, userAgent = ""): Markup {
  const links = orderLinks(apps, userAgent);
  return html`<div class="pic-order-wrap" data-pic-order>
  ${links.map((l) => html`<a class="pic-order" href="${l.href}" target="_blank" rel="noopener">${l.label}${picIcon("external", 20)}</a>`)}
  <p class="pic-order-note">${ORDER_NOTE_APP}</p>
</div>`;
}

/** "View on Santé shop" (PIC-PARTNER-BRANDS): an info link to the product's Santé shop page (price and stock are there), separate from the order button. Drawn only for a valid address. */
export function shopLink(p: Detail): Markup {
  const url = shopUrl(p.shop_url);
  if (!url) return html``;
  return html`<p class="pic-shop" data-pic-shop><a class="pic-shop-link" href="${url}" target="_blank" rel="noopener noreferrer">${SHOP_LABEL}${picIcon("external", 16)}</a></p>`;
}

function glance(p: Detail): Markup {
  const rows = p.quick_facts;
  if (rows.length === 0) return html``;
  return html`<aside class="pic-glance" aria-labelledby="pic-glance-h">
  <h2 id="pic-glance-h">${picIcon("info", 24)}Product at a Glance</h2>
  <dl class="pic-facts">${rows.map((r) => html`<div><dt>${picIcon(r.icon || "calendar", 22)}<span>${r.label}:</span></dt><dd>${r.value}</dd></div>`)}</dl>
</aside>`;
}

function actions(p: Detail): Markup {
  const dls = p.downloads.filter((d) => safeLink(d.url));
  return html`<div class="pic-actions">
  <button type="button" class="pic-btn" data-pic-share>${picIcon("share", 18)}Share</button>
  ${dls.length ? html`<button type="button" class="pic-btn" data-pic-dl aria-haspopup="dialog">${picIcon("download", 18)}Download Resources</button>` : ""}
  <span class="pic-share-msg" role="status" aria-live="polite" data-pic-share-msg></span>
</div>`;
}

function downloadDialog(downloads: Download[]): Markup {
  const rows = downloads.filter((d) => safeLink(d.url));
  if (rows.length === 0) return html``;
  return html`<dialog class="pic-dialog" data-pic-dialog aria-labelledby="pic-dl-h" tabindex="-1" autofocus>
  <div class="pic-dialog-hd"><h2 id="pic-dl-h">Download Resources</h2><button type="button" class="pic-x" data-pic-dl-close aria-label="Close">${picIcon("close", 20)}</button></div>
  <ul class="pic-dl-list">${rows.map((d) => html`<li><span class="pic-dl-ic">${picIcon("doc", 22)}</span><span class="pic-dl-tx"><strong>${d.title}</strong><small>${[d.type, sizeText(d.size_bytes)].filter(Boolean).join(" · ")}</small></span><a class="pic-btn pic-btn-solid pic-btn-sm" href="${safeLink(d.url)}" target="_blank" rel="noopener noreferrer">Download<span class="pic-sr"> ${d.title}</span></a></li>`)}</ul>
</dialog>`;
}

/** The option controls of a display group (contract v1), drawn above the order button: one native radio group per option group with two or more values
    (fieldset + legend, a shared name, a round bullet and the label; never a button, so nothing looks like the order button), a fixed fact for one value.
    js/pic-detail.js swaps the page in place when a radio changes (data-href is that item's own page, ?tab= kept). A value no item can give with the earlier
    choices kept is a disabled radio with the reason as text (aria-describedby). The browser's own arrow-key handling moves between the enabled radios. */
/** The health topic popup: js/pic-detail.js fills it with that topic's own page (the same sections the topic page shows) when Learn More is clicked; without script the link goes to that page. */
function topicDialog(p: Detail): Markup {
  if (!p.health || p.health.topics.length === 0) return html``;
  return html`<dialog class="pic-dialog pic-topic-dialog" data-pic-topic-dialog aria-labelledby="pic-topic-dlg-h" tabindex="-1" autofocus>
  <div class="pic-dialog-hd"><h2 id="pic-topic-dlg-h" data-pic-topic-title></h2><button type="button" class="pic-x" data-pic-topic-close aria-label="Close">${picIcon("close", 20)}</button></div>
  <div class="pic-topic-dlg-body" data-pic-topic-body></div>
</dialog>`;
}

function variantControls(plan: VariantPlan, tab: TabId): Markup {
  const q = tab === "overview" ? "" : `?tab=${tab}`;
  return html`<div class="pic-variants" data-pic-variants>
  ${plan.selectors.map((sel) => html`<fieldset class="pic-vgroup" data-pic-vgroup>
    <legend class="pic-vlabel">${sel.group.label}</legend>
    <div class="pic-vopts">
      ${sel.choices.map((c) => (c.target
        ? html`<label class="pic-vopt${c.selected ? " is-on" : ""}"><input class="pic-vradio" type="radio" name="pic-vg-${sel.group.key}" value="${c.target}"${c.selected ? html` checked` : ""} data-pic-variant="${c.target}" data-href="${productHref(c.target)}${q}"><span class="pic-vdot" aria-hidden="true"></span><span class="pic-vtext">${c.value.label}</span></label>`
        : html`<label class="pic-vopt is-off"><input class="pic-vradio" type="radio" name="pic-vg-${sel.group.key}" value="" disabled aria-describedby="pic-vr-${sel.group.key}-${c.value.key}"><span class="pic-vdot" aria-hidden="true"></span><span class="pic-vtext">${c.value.label}<small id="pic-vr-${sel.group.key}-${c.value.key}">${c.reason}</small></span></label>`))}
    </div>
  </fieldset>`)}
  ${plan.fixed.length ? html`<ul class="pic-vfixed" aria-label="Fixed details">${plan.fixed.map((f) => html`<li><strong>${f.label}:</strong> ${f.value}</li>`)}</ul>` : ""}
</div>`;
}

function hero(p: Detail, tab: TabId, apps: AppLinks, userAgent: string, affiliate = false): Markup {
  const g = p.group;
  const plan = variantPlan(g);
  // With a group the page shows its title and description in place of the variant's; the pack wording the selector conveys is not repeated under the title.
  const sub = plan && plan.selectors.length ? "" : [p.variant_label, p.packaging].filter(Boolean).join(" · ");
  const title = g ? g.title : p.name;
  const desc = g && g.description ? g.description : p.short_description;
  return html`<div class="pic-hero">
  <div class="pic-h-crumbs">${detailCrumbs(p)}</div>
  <div class="pic-h-head">
    ${p.category.name ? html`<p class="pic-kicker">${p.category.name}</p>` : ""}
    ${p.partner_brand ? html`<p class="pic-badge pic-partner pic-partner-hero" data-partner-brand>${PARTNER_LABEL}</p>` : ""}
    ${p.is_sample ? html`<p class="pic-badge pic-badge-sample pic-sample" data-pic-sample>${SAMPLE_BADGE}</p>` : ""}
    <h1 id="pic-title">${title}</h1>
    ${sub ? html`<p class="pic-variant">${sub}</p>` : ""}
  </div>
  <div class="pic-h-gallery">${gallery(p)}</div>
  <div class="pic-h-rest">
    ${p.tagline ? html`<p class="pic-tagline">${p.tagline}</p>` : ""}
    ${desc ? html`<p class="pic-desc">${desc}</p>` : ""}
    ${p.highlights.length ? html`<ul class="pic-hl">${p.highlights.map((h) => html`<li><span class="pic-tick">${picIcon("check", 14)}</span>${h}</li>`)}</ul>` : ""}
    ${plan ? variantControls(plan, tab) : ""}
    ${affiliate ? affiliateOrderButton() : html`${orderButton(p, apps, userAgent)}${shopLink(p)}`}
  </div>
  <div class="pic-h-glance">${glance(p)}</div>
  <div class="pic-h-actions">${actions(p)}</div>
</div>`;
}

/* ---- tab panels ------------------------------------------------------------------------------------------------- */

function topicCard(slug: string, t: Topic): Markup {
  return html`<article class="pic-topic">
  <span class="pic-topic-ic">${picIcon(t.icon, 34)}</span>
  <div class="pic-topic-bd">
    <h3>${t.name}</h3>
    ${t.summary ? html`<p>${t.summary}</p>` : ""}
    <a class="pic-more" href="${topicHref(slug, t.slug)}" data-pic-topic="${t.slug}">Learn More${picIcon("arrow", 16)}<span class="pic-sr"> about ${t.name}</span></a>
  </div>
</article>`;
}

function aboutCard(p: Detail): Markup {
  const o = orderVideos(p.videos.filter((v) => embedUrl(v.url)));
  const video = o ? html`<div class="pic-about-video">${videoBlock(o.main, { hideTitle: true, autoplay: true })}</div>` : "";
  if (!p.about) return o ? html`<section class="pic-card pic-about has-video" aria-label="Product video">${video}</section>` : html``;
  // ruling PIC-VIDEO-RIGHT-OF-OVERVIEW: the featured video sits beside the text. The supporting image now shows in "Why it stands out" (overviewImage), never twice.
  return html`<section class="pic-card pic-about${o ? " has-video" : ""}" aria-labelledby="pic-about-h">
  <div class="pic-about-tx"><h2 id="pic-about-h">About the Product</h2>${blocksMarkup(p.about.blocks)}</div>
  ${o ? video : ""}
</section>`;
}

function healthSection(p: Detail): Markup {
  if (!p.health || p.health.topics.length === 0) return html``;
  const topics = p.health.topics;
  return html`<section class="pic-health" aria-labelledby="pic-health-h">
  <div class="pic-health-hd"><span class="pic-health-ic">${picIcon("leaf", 34)}</span><div><h2 id="pic-health-h">Health &amp; Wellness Benefits</h2><p>${p.health.intro || HEALTH_INTRO}</p></div></div>
  <div class="pic-topics">${topics.map((t) => topicCard(p.slug, t))}</div>
</section>`;
}

const TILES: Record<string, { label: string; icon: string }> = {
  qa: { label: "Customer Q&A", icon: "chat" }, guide: { label: "Presentation Guide", icon: "board" }, research: { label: "Research Library", icon: "books" },
  marketing: { label: "Marketing Resources", icon: "image" }, claims: { label: "Claims & Guidelines", icon: "shield-check" },
};
export const tileLabel = (m: string): string => TILES[m]?.label ?? m;

/** "Why it stands out": the owner-encoded advantages from the answer (PIM "advantages", inherited by variants); nothing when there are none. Rulings PRODUCT-OVERVIEW-REWORK, PRODUCT-ADVANTAGES-FIELD. */
function advantages(p: Detail): Markup {
  if (p.advantages.length === 0) return html``;
  return html`<section class="pic-card pic-adv" aria-labelledby="pic-adv-h"><h2 id="pic-adv-h">Why it stands out</h2>
  <ul class="pic-adv-list">${p.advantages.map((h) => html`<li><span class="pic-tick">${picIcon("check", 14)}</span><span>${h}</span></li>`)}</ul></section>`;
}

/** The Overview picture beside the advantages (ruling VM-ROUND3-FEEDBACK: image left, text right): the product's second photo, a lifestyle photo first, else another
    gallery photo, else the About image when the About card shows a video instead of it; never the photo the hero opens on, and never the About image the card above
    already shows (no photo twice in a row). Nothing when there is none. */
function overviewImage(p: Detail): Markup {
  const photos = p.gallery.filter((g) => g.kind !== "video" && safeImage(g.url));
  const first = photos[0]?.url ?? "";
  // The editor-chosen slot is the Overview "supporting image" (detail.about.image); the About card no longer draws it, so it shows once, here.
  const slot = p.about?.image && safeImage(p.about.image.url) && p.about.image.url !== first ? p.about.image : null;
  const rest = photos.slice(1).filter((g) => g.url !== first);
  const pick = slot ?? rest.find((g) => /lifestyle/i.test(g.kind)) ?? rest[0];
  if (!pick) return html``;
  // The API sends one full-size photo (no thumbnail variant, 2 MB cap), so css holds it to the column's width; it is decoded lazily.
  return html`<figure class="pic-ovimg"><img src="${safeImage(pick.url)}" alt="${pick.alt || p.name}" loading="lazy" decoding="async"></figure>`;
}

function related(p: Detail): Markup {
  if (p.related.length === 0) return html``;
  return html`<section class="pic-card pic-related" aria-labelledby="pic-rel-h">
  <h2 id="pic-rel-h"><span aria-hidden="true">${picIcon("layers", 34)}</span>Related Products</h2>
  <ul class="pic-rel-list">${p.related.map((r) => html`<li><a class="pic-rel" href="${productHref(r.slug)}">
    <span class="pic-rel-img">${r.image && safeImage(r.image.url) ? imgTag(r.image) : html`<span class="pic-rel-none">${picIcon("image", 28)}</span>`}</span>
    <span class="pic-rel-tx"><strong>${r.name}</strong>${[r.variant_label, r.packaging].filter(Boolean).length ? html`<small>${[r.packaging, r.variant_label].filter(Boolean).join(" · ")}</small>` : ""}<span class="pic-more">View Product${picIcon("arrow", 16)}</span></span></a></li>`)}</ul>
</section>`;
}

function storeArticles(p: Detail): Markup {
  if (p.store_articles.length === 0) return html``;
  return html`<section class="pic-articles" aria-labelledby="pic-art-h"><h2 id="pic-art-h">Articles from your store</h2>
  <ul class="pic-art-list">${p.store_articles.map((a) => { const c = safeImage(a.cover_url); return html`<li><a class="pic-art" href="${PRODUCTS_PATH}${encodeURIComponent(a.id)}/">${c ? html`<img src="${c}" alt="" loading="lazy" decoding="async">` : ""}<span><strong>${a.title}</strong>${a.summary ? html`<small>${a.summary}</small>` : ""}</span></a></li>`; })}</ul></section>`;
}

function overview(p: Detail): Markup {
  const ad = advantages(p);
  const im = overviewImage(p);
  const both = ad.value !== "" && im.value !== "";
  return html`${aboutCard(p)}${healthSection(p)}
  ${ad.value || im.value ? html`<div class="pic-duo${both ? " is-both" : ""}">${im}${ad}</div>` : ""}
  ${moreVideos(p)}${related(p)}${storeArticles(p)}`;
}

/** The empty state of an info-only product's Nutrition Facts and How to Use tabs. */
function detailsSoon(id: string, title: string): Markup {
  return html`<section class="pic-card" aria-labelledby="${id}" data-pic-soon><h2 id="${id}">${title}</h2><p class="pic-soon">${DETAILS_SOON}</p></section>`;
}
function ingredientCard(i: Ingredient): Markup {
  return html`<article class="pic-card pic-ing">${imgTag(i.image, "pic-ing-img")}<div><h3>${i.name}</h3>${i.role ? html`<p class="pic-role">${i.role}</p>` : ""}${i.short ? html`<p>${i.short}</p>` : ""}${blocksMarkup(i.detail)}${i.precautions ? html`<p class="pic-note"><strong>Precautions:</strong> ${i.precautions}</p>` : ""}</div></article>`;
}
function nutritionTable(n: NonNullable<NonNullable<Detail["ingredients"]>["nutrition"]>): Markup {
  const dv = n.rows.some((r: NutritionRow) => r.dv);
  return html`<section class="pic-card" aria-labelledby="pic-nut-h"><h2 id="pic-nut-h">Nutrition Facts</h2>
  ${n.serving_size || n.servings ? html`<p class="pic-serving">${[n.serving_size ? `Serving size: ${n.serving_size}` : "", n.servings ? `Servings per container: ${n.servings}` : ""].filter(Boolean).join(" · ")}</p>` : ""}
  ${n.rows.length ? html`<div class="pic-table-wrap"><table class="pic-table"><thead><tr><th scope="col">Nutrient</th><th scope="col">Amount</th>${dv ? html`<th scope="col">% Daily Value</th>` : ""}</tr></thead>
  <tbody>${n.rows.map((r) => html`<tr><th scope="row">${r.label}</th><td>${[r.amount, r.unit].filter(Boolean).join(" ")}</td>${dv ? html`<td>${r.dv}</td>` : ""}</tr>`)}</tbody></table></div>` : ""}
  ${n.label_image ? html`<figure class="pic-label-img">${imgTag(n.label_image)}<figcaption>Official nutrition label</figcaption></figure>` : ""}</section>`;
}
/** The Nutrition Facts tab (ruling VM-ROUND5-FEEDBACK): row 1 is the nutrition facts photo (left) beside Key Ingredients and Ingredients (right); the Nutrition Facts table card
    is full width below both; Dietary Information last. A phone stacks everything. Without the photo the details run full width as before. */
function ingredientsPanel(p: Detail): Markup {
  const g = p.ingredients;
  const facts = p.nutrition_facts_image && safeImage(p.nutrition_facts_image.url) ? p.nutrition_facts_image : null;
  if (soon(p) && !hasNutritionContent(p)) return detailsSoon("pic-nut-soon-h", "Nutrition Facts");
  if (!g && !facts) return html``;
  const top = g ? html`${g.cards.length ? html`<section aria-labelledby="pic-ingc-h"><h2 id="pic-ingc-h" class="pic-h2">Key Ingredients</h2><div class="pic-ing-grid">${g.cards.map(ingredientCard)}</div></section>` : ""}
  ${g.full_list ? html`<section class="pic-card" aria-labelledby="pic-ingl-h"><h2 id="pic-ingl-h">Ingredients</h2><p>${g.full_list}</p></section>` : ""}` : html``;
  const table = g && g.nutrition ? nutritionTable(g.nutrition) : "";
  const dietary = g && g.dietary.length ? html`<section class="pic-card" aria-labelledby="pic-diet-h"><h2 id="pic-diet-h">Dietary Information</h2><ul class="pic-chips">${g.dietary.map((d) => html`<li>${d}</li>`)}</ul></section>` : "";
  if (!facts) return html`${top}${table}${dietary}`;
  const url = safeImage(facts.url);
  const alt = facts.alt || `${p.name} nutrition facts`;
  return html`<div class="pic-nduo${top.value ? " is-both" : ""}">
  <figure class="pic-nfacts"><a href="${url}" target="_blank" rel="noopener noreferrer"><img src="${url}" alt="${alt}" decoding="async"><span class="pic-sr"> (opens the nutrition facts photo in a new tab)</span></a></figure>
  ${top.value ? html`<div class="pic-ndetails">${top}</div>` : ""}
</div>${table}${dietary}`;
}

function usagePanel(p: Detail): Markup {
  const u = p.usage;
  if (soon(p) && !hasUsageContent(p)) return detailsSoon("pic-use-soon-h", "How to Use");
  if (!u) return html``;
  return html`${usageSteps(u.steps).length ? html`<section class="pic-card" aria-labelledby="pic-use-h"><h2 id="pic-use-h">How to Use</h2><ol class="pic-steps">${usageSteps(u.steps).map((s) => html`<li><span class="pic-step-n" aria-hidden="true">${s.n}</span><div>${s.title ? html`<h3>${s.title}</h3>` : ""}${s.text ? html`<p>${s.text}</p>` : ""}${imgTag(s.image, "pic-step-img")}${s.video ? videoBlock(s.video, { level: 4 }) : ""}</div></li>`)}</ol></section>` : ""}
  ${u.recommended ? html`<section class="pic-card"><h2>Recommended Use</h2><p>${u.recommended}</p></section>` : ""}
  ${u.storage ? html`<section class="pic-card"><h2>Storage</h2><p>${u.storage}</p></section>` : ""}
  ${u.precautions.length ? html`<section class="pic-card"><h2>Precautions</h2><ul>${u.precautions.map((x) => html`<li>${x}</li>`)}</ul></section>` : ""}`;
}

/** A stored token ("narrative_review") as plain words ("Narrative review"); the API sends the token, not a label. */
export function humanize(token: string): string {
  const known = STUDY_LABEL[token];
  if (known) return known;
  const t = token.replace(/[_-]+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}
/** The study types the backend names (PIC_STUDY_TYPES) with a label of their own; any other token is spelled out by humanize(). */
const STUDY_LABEL: Record<string, string> = {
  systematic_review: "Systematic review", meta_analysis: "Meta-analysis", randomized_controlled_trial: "Randomized controlled trial",
  human_clinical: "Human clinical study", observational: "Observational study", animal: "Animal study", laboratory: "Laboratory study",
  narrative_review: "Narrative review", other: "Other study type",
};
const SCOPE_LABEL: Record<string, string> = {
  finished_product: "Studied on: finished product", ingredient: "Studied on: ingredient", nutrient: "Studied on: nutrient", plant_source: "Studied on: plant source",
  different_formulation: "Studied on: a different formulation", general: "General topic",
};
/** One research record: the evidence scope is shown first and prominently (spec 14.3); the rest opens on demand. */
export function researchCardMarkup(r: ResearchCard): Markup {
  const links = citeLinks(r.links);
  const meta = [r.authors, r.journal, r.year].filter(Boolean).join(" · ");
  return html`<article class="pic-res">
  <div class="pic-res-top">${r.scope ? html`<span class="pic-scope pic-scope-${r.scope}">${SCOPE_LABEL[r.scope]}</span>` : ""}${r.study_type ? html`<span class="pic-type">${humanize(r.study_type)}</span>` : ""}</div>
  <h3>${r.title}</h3>
  ${meta ? html`<p class="pic-res-meta">${meta}</p>` : ""}
  ${r.subject ? html`<p class="pic-res-meta">Subject: ${r.subject}</p>` : ""}
  ${r.summary ? html`<p>${r.summary}</p>` : ""}
  ${r.relevance ? html`<div class="pic-relevance" role="group" aria-label="Relevance to this product"><h4>Relevance to this product</h4>
    ${r.relevance.scope && SCOPE_LABEL[r.relevance.scope] ? html`<p class="pic-res-meta">${SCOPE_LABEL[r.relevance.scope]}</p>` : ""}
    ${blocksMarkup(r.relevance.interpretation)}${r.relevance.limitations ? html`<p><strong>Limitations for this product:</strong> ${r.relevance.limitations}</p>` : ""}</div>` : ""}
  ${r.findings || r.limitations || r.topics.length ? html`<details class="pic-more-info"><summary>Findings and limitations</summary>
    ${r.topics.length ? html`<p class="pic-res-meta">Related topics: ${r.topics.join(", ")}</p>` : ""}
    ${r.findings ? html`<h4>Main findings</h4><p>${r.findings}</p>` : ""}${r.limitations ? html`<h4>Limitations</h4><p>${r.limitations}</p>` : ""}</details>` : ""}
  ${links.length ? html`<p class="pic-res-links">${links.map((l) => html`<a class="pic-more" href="${l.href}" target="_blank" rel="noopener noreferrer">${l.label}${picIcon("external", 14)}<span class="pic-sr"> (opens in a new tab)</span></a>`)}</p>` : ""}
</article>`;
}
/** The house card-title band (the Partnership pages' card head: .fn-head, .card-chip, .card-title, .card-sub; here .pic-chead in css/pic-detail.css): a green band across the top of the card with the title in white and a line below it. */
function cardHead(id: string, icon: string, title: string, sub: string): Markup {
  return html`<div class="pic-chead"><div class="card-title-wrap"><span class="card-chip">${picIcon(icon, 18)}</span><div><h2 class="card-title" id="${id}">${title}</h2>${sub ? html`<p class="card-sub">${sub}</p>` : ""}</div></div></div>`;
}
function researchPanel(p: Detail): Markup {
  const r = p.research;
  if (!r) return html``;
  // ruling VM-ROUND3-FEEDBACK: one mother card titled Science & Research; the references are rows inside it (dividers), never cards in a card.
  return html`<section class="pic-card pic-rcard pic-headed" aria-labelledby="pic-rp-h">${cardHead("pic-rp-h", "microscope", "Science & Research", RESEARCH_INTRO)}
  ${r.count > 0 ? html`<p class="pic-rs-count">${r.count} reviewed ${r.count === 1 ? "reference" : "references"}</p>` : ""}
  ${r.summary ? html`<p class="pic-rs-sum">${r.summary}</p>` : ""}
  <p class="pic-note">Evidence about an ingredient is not clinical proof for the finished product. Each record shows what was studied.</p>
  ${r.publications.length ? html`<div class="pic-res-list pic-res-rows">${r.publications.map(researchCardMarkup)}</div>` : ""}
  ${r.count > r.publications.length ? html`<p class="pic-viewall"><a class="pic-btn" href="${researchHref(p.slug)}">View all ${r.count} references${picIcon("arrow", 16)}</a></p>` : ""}</section>`;
}

/** The Media Library tab: the Partnership Media Library itself (views/sante/media.ts mediaLibrary, the same form, search, Type / Category / Product category / Sort dropdowns,
    cards with Copy caption, NEW badge, Download and the preview popup, and "Load 12 more"), over this product's media (the answer's `media_library`). The filters are a GET form back to
    this page with tab=media; lib/pic-media.ts does the filtering and paging. */
function mediaWhere(slug: string): MediaWhere {
  const href = (f: MediaFilters, shown = 0): string => {
    const q = new URLSearchParams({ tab: "media" });
    if (f.type) q.set("type", f.type);
    if (f.category) q.set("category", f.category);
    if (f.product_category) q.set("product_category", f.product_category);
    if (f.search) q.set("search", f.search);
    if (f.sort && f.sort !== "newest") q.set("sort", f.sort);
    if (shown > MEDIA_PAGE_SIZE) q.set("shown", String(shown));
    return `${productHref(slug)}?${q.toString()}`;
  };
  return { action: productHref(slug), hidden: { tab: "media" }, clear: href({ type: "", category: "", product_category: "", search: "", sort: "newest" }), href };
}
function mediaPanel(p: Detail, params: URLSearchParams): Markup {
  const v = productMediaView(p.media_library, params);
  return html`<section class="pic-card pic-mlib pic-headed" aria-labelledby="pic-media-h">${cardHead("pic-media-h", "image", "Media Library", "Photos and videos you can share.")}
  ${p.media_library.length ? mediaLibrary(v.f, v.list, v.items, v.shown, mediaWhere(p.slug)) : html`<p>No media yet.</p>`}</section>`;
}
export { mediaWhere };

function faqPanel(p: Detail): Markup {
  return html`<section class="pic-card pic-headed" aria-labelledby="pic-faq-h">${cardHead("pic-faq-h", "chat", "Frequently Asked Questions", "Answers to common questions about this product.")}
  <div class="pic-faq">${p.faqs.map((f) => html`<details><summary>${f.q}</summary><div class="pic-faq-a">${blocksMarkup(f.a)}${f.category ? html`<p class="pic-res-meta">${f.category}</p>` : ""}</div></details>`)}</div></section>`;
}

/* ---- the page --------------------------------------------------------------------------------------------------- */

/** /dashboard/products/<slug>/. `active` is the tab named by ?tab= (tabOf). */
export function detailContent(p: Detail, active: TabId, params: URLSearchParams = new URLSearchParams(), apps: AppLinks = NO_APP_LINKS, userAgent = "", affiliate = false): Markup {
  const tabs = visibleTabs(p);
  const panels: Record<TabId, Markup> = {
    overview: overview(p), ingredients: ingredientsPanel(p), usage: usagePanel(p), research: researchPanel(p), media: mediaPanel(p, params), faqs: faqPanel(p),
  };
  return html`<div class="pd md-plain pic pic-page" data-md-page="pic-detail" data-pic-slug="${p.slug}">
  ${hero(p, active, apps, userAgent, affiliate)}
  <div class="pic-vm">
    <nav class="pic-vmenu" role="tablist" aria-orientation="vertical" aria-label="Product information" data-pic-tabs>${tabs.map((t) => html`<a class="pic-vtab${t === active ? " active" : ""}" role="tab" id="pic-tab-${t}" href="${t === "overview" ? "?" : `?tab=${t}`}" data-pic-tab="${t}" aria-controls="pic-panel-${t}" aria-selected="${t === active ? "true" : "false"}" tabindex="${t === active ? "0" : "-1"}"><span class="pic-vlbl">${TAB_LABELS[t]}</span></a>`)}</nav>
    <div class="pic-vbody">${tabs.map((t) => html`<section class="pic-panel" role="tabpanel" id="pic-panel-${t}" aria-labelledby="pic-tab-${t}" data-pic-panel="${t}"${t === active ? "" : html` hidden`}><div class="pic-vcontent">${panels[t]}</div></section>`)}</div>
  </div>
  ${downloadDialog(p.downloads)}
  ${topicDialog(p)}
</div>`;
}

export const PIC_STYLES = ["css/pack-select.css", "css/pack-media.css", "css/pic-base.css", "css/pic-detail.css"];
export const PIC_SCRIPTS = ["js/pack-select.js", "js/pack-media.js", "js/pic-detail.js"];
