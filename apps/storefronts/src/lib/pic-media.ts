/* A product page's Media Library (ClickUp z8uq9m92fv, round 5): the Partnership Media Library's own list, search, Type / Category / Product category / Sort
   filters and "Load 12 more", over this product's media (the backend's `media_library`). The partnership's call (member/media) is not used: the answer already holds
   the product's few photos and videos, so the same filtering, sorting and paging is done here, the way apps/media_library/api.py does it for the Partnership page. */
import type { MediaAsset, MediaList, MediaOption } from "./media-api.ts";
import { MAX_SHOWN, PAGE_SIZE, SORTS, TYPES, type Filters } from "../views/sante/media.ts";

const TOKEN = /^[A-Za-z0-9_-]{1,40}$/;
const whole = (text: string | null, max: number): number => Math.min(text !== null && /^\d{1,6}$/.test(text) ? Number(text) : 0, max);

/** The filters in the address, cleaned. Category values are this product's own (any short token); the list simply has no match for one it does not hold. */
export function productFilters(params: URLSearchParams): Filters {
  const token = (k: string): string => { const v = params.get(k); return v !== null && TOKEN.test(v) ? v : ""; };
  const type = token("type");
  const sort = params.get("sort");
  return {
    type: (TYPES as readonly string[]).includes(type) ? type : "", category: token("category"), product_category: token("product_category"),
    sort: sort !== null && (SORTS as readonly string[]).includes(sort) ? sort : "newest",
    search: (params.get("search") ?? "").replace(/\s+/g, " ").trim().slice(0, 100),
  };
}

function options(items: MediaAsset[], value: (a: MediaAsset) => string, label: (a: MediaAsset) => string): MediaOption[] {
  const seen = new Map<string, MediaOption>();
  for (const a of items) {
    const v = value(a);
    if (!v) continue;
    const o = seen.get(v);
    if (o) o.count += 1; else seen.set(v, { value: v, label: label(a) || v, count: 1 });
  }
  return [...seen.values()];
}

/** The page of `offset` for the filters: the filter options come from every item (as the Partnership's do), the cards from the matching ones. */
export function productMediaList(all: MediaAsset[], f: Filters, offset: number): MediaList {
  const q = f.search.toLowerCase();
  const match = all.filter((a) => (!f.type || a.asset_type === f.type) && (!f.category || a.category === f.category)
    && (!f.product_category || a.product_category === f.product_category) && (!q || a.title.toLowerCase().includes(q) || a.caption.toLowerCase().includes(q)));
  const ordered = f.sort === "oldest" ? [...match].reverse() : match;
  const items = ordered.slice(offset, offset + PAGE_SIZE);
  const next = offset + items.length;
  return {
    items, count: match.length, offset, next_offset: next < match.length ? next : null,
    options: {
      type: options(all, (a) => a.asset_type, (a) => (a.asset_type === "video" ? "Video" : "Image")),
      category: options(all, (a) => a.category, (a) => a.category_label),
      product_category: options(all, (a) => a.product_category, (a) => a.product_category_label),
    },
  };
}

/** What the address asks for: the first `shown` cards (rounded up to whole pages), as the Partnership tab does. */
export function productMediaView(all: MediaAsset[], params: URLSearchParams): { f: Filters; list: MediaList; items: MediaAsset[]; shown: number } {
  const f = productFilters(params);
  const pages = Math.max(1, Math.ceil(whole(params.get("shown"), MAX_SHOWN) / PAGE_SIZE));
  const list = productMediaList(all, f, 0);
  const items = productMediaList(all, f, 0).items;
  for (let i = 1; i < pages; i++) { const more = productMediaList(all, f, i * PAGE_SIZE); items.push(...more.items); list.next_offset = more.next_offset; }
  return { f, list: { ...list, items }, items, shown: items.length };
}

/** The in-place "Load 12 more" page (?fragment=1&offset=N): the cards from `offset` and the next link. */
export function productMediaPage(all: MediaAsset[], params: URLSearchParams): { f: Filters; list: MediaList; offset: number } {
  const f = productFilters(params);
  const offset = Math.floor(whole(params.get("offset"), MAX_SHOWN) / PAGE_SIZE) * PAGE_SIZE;
  return { f, list: productMediaList(all, f, offset), offset };
}
