/* The Partnership shell for the Product Information Center catalog (ClickUp z8uq9mq4uw, PIC FE-5; ruling PIC-CATALOG-PARTNERSHIP-LAYOUT).
   A PIC-LOCAL COPY of the Partnership page's frame, kept in this one module (and css/pic-shell.css) so the catalog looks identical to the Partnership pages
   until both branches are on main. Copied, not merged, from origin/feat/partner-ui-u3u4-fe @ af0a55ad0ecfca6049036261bb5d8f2c43427644:
     apps/storefronts/src/views/sante/partnership.ts  (partnershipFrame, partnershipMenu, rankHero, cardHead)
     apps/storefronts/src/views/sante/media.ts        (mediaLibrary: the .ml-tools filter row: search pill, sort pill)
     apps/storefronts/public/assets/sante/css/pack-partnership.css and pack-media.css (the matching rules, in css/pic-shell.css, scoped under .pic-ps)
   Same markup and class names as the source (phq, phq-card, rank-hero, phq-cols, sec-tabs, sec-tab, sec-count, fn-head, card-title, ml-tools, ml-search, ml-sort ...);
   the hero's content is this page's (title, line, image) and the menu entries are the product categories. Pic-only classes are prefixed pic-.
   DEDUPE FOLLOW-UP (logged, not in this task): once feat/partner-ui-u3u4-fe and PIC are both on main, swap this module for the shared partnershipFrame/partnershipMenu
   in one small PR and delete this file and css/pic-shell.css. Every value goes through the html tag (escaped). */
import { html, type Markup } from "../../lib/html.ts";

const SVG = (d: string, size = 16): Markup => html`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d.split("|").map((p) => html`<path d="${p}"/>`)}</svg>`;
/** The icons the shell draws (the Partnership's own icon style): the card head chip, the search and the sort. */
export const SHELL_ICONS = {
  products: "M21 8l-9-5-9 5v8l9 5 9-5z|M3 8l9 5 9-5|M12 13v8",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3",
  sort: "M3 6h13|M3 12h9|M3 18h5|M17 10v10|M14 17l3 3 3-3",
};

/** The Partnership card head: the green strip with an icon chip, the title and one line. */
export function cardHead(icon: string, title: string, sub: string): Markup {
  return html`<div class="fn-head"><div class="card-title-wrap"><span class="card-chip">${SVG(icon, 15)}</span><div><div class="card-title">${title}</div><div class="card-sub">${sub}</div></div></div></div>`;
}

/** The hero card under the main menu (the Partnership's rank-hero card: flat Santé green, white text). The title is the page's h1; the image sits at the right, and with no image the hero is plain green. */
export function shellHero(o: { title: string; line: string; image: { src: string; alt: string } | null; icon: Markup | null }): Markup {
  return html`<section class="phq-card rank-hero pic-hero" data-pic="hero">
  ${o.image ? html`<img class="pic-hero-img" src="${o.image.src}" alt="" loading="eager"><div class="pic-hero-ov"></div>` : ""}
  ${o.icon ? html`<span class="pic-hero-ic" aria-hidden="true">${o.icon}</span>` : ""}
  <div class="pic-hero-tx"><h1 class="pic-hero-h">${o.title}</h1>${o.line ? html`<p class="pic-hero-p">${o.line}</p>` : ""}</div>
</section>`;
}

export type ShellMenuItem = { href: string; label: string; count: number | null; active: boolean; icon: Markup; attrs?: Markup };

/** The vertical menu (the Partnership's sec-tabs, as links): the active entry is marked as there. */
export function shellMenu(label: string, items: ShellMenuItem[]): Markup {
  return html`<nav class="sec-tabs" aria-label="${label}">${items.map((i) => html`<a class="sec-tab${i.active ? " active" : ""}" href="${i.href}"${i.active ? html` aria-current="page"` : ""}${i.attrs ?? ""}>${i.icon}<span class="sec-lbl">${i.label}</span>${i.count === null ? "" : html` <span class="sec-count tnum">${i.count}</span>`}</a>`)}</nav>`;
}

export type FilterRow = { formId: string; action: string; search: { value: string; placeholder: string; max: number; label: string }; sort: { value: string; options: { value: string; label: string }[]; label: string }; /** Extra state a GET form keeps (e.g. tab=partner). */ hidden?: Record<string, string> };

/** The Media Library's filter row (one line: the search pill with its icon, then the sort pill with its leading icon), inside a GET form. A <noscript> Apply button covers no script. */
export function filterRow(o: FilterRow): Markup {
  return html`<form class="ml-form" id="${o.formId}" role="search" method="get" action="${o.action}">
    ${Object.entries(o.hidden ?? {}).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
    <div class="ml-tools">
      <label class="ml-search">${SVG(SHELL_ICONS.search, 16)}<span class="pic-sr">${o.search.label}</span><input id="pic-q" type="search" name="q" value="${o.search.value}" maxlength="${o.search.max}" placeholder="${o.search.placeholder}" autocomplete="off" enterkeyhint="search"></label>
      <div class="ml-sort">${SVG(SHELL_ICONS.sort, 15)}<select id="pic-sort" name="sort" aria-label="${o.sort.label}" data-pk-select data-pk-select-nofilter data-placeholder="${o.sort.options[0]?.label ?? ""}" data-pic-sort>${o.sort.options.map((s) => html`<option value="${s.value}"${s.value === o.sort.value ? html` selected` : ""}>${s.label}</option>`)}</select></div>
      <button class="pic-sr" type="submit" tabindex="-1" aria-hidden="true">Search</button>
      <noscript><button class="ml-act ml-act-go" type="submit">Apply</button></noscript>
    </div>
  </form>`;
}

/** The one frame: the hero, then two columns, the menu and the body. `menu` is null when there are no entries (the body then takes the whole width). */
export function shellFrame(o: { page: string; state: string; hero: Markup; menu: Markup | null; body: Markup }): Markup {
  return html`<div class="pd md-plain phq pic-ps" data-md-page="${o.page}" data-pic-state="${o.state}">
  ${o.hero}
  <div class="phq-cols${o.menu ? "" : " pic-nomenu"}">
    ${o.menu ?? ""}
    <div class="phq-body">${o.body}</div>
  </div>
</div>`;
}

/** The main card: the Partnership card head over the body (Media Library style). */
export function shellCard(icon: string, title: string, sub: string, body: Markup): Markup {
  return html`<section class="phq-card phq-store">${cardHead(icon, title, sub)}${body}</section>`;
}
