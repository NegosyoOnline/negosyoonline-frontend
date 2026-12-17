/* The member Product Information Center catalog call to Django (backend apps/education PIC member API, contract section 1:
   POST /storefront/v1/member/pic/catalog/ with {host, token, category?, q?, sort?}). Same rules as src/lib/education-api.ts:
   the member session travels as data; a 404 is "unavailable" (unknown category, members off, host not served); a 401 is "refused";
   anything else is "failed". Every field is read defensively: a product or category the page cannot draw is left out, never half-drawn.
   All text is plain text (never HTML); images are {url, alt} or null. There is no price, stock or order field anywhere. */
import { packPost, type Calls, type PackResult } from "./pack-api.ts";

type Args = { host: string; token: string };

export const PIC_SORTS = ["featured", "name_asc", "name_desc", "recent"] as const;
export type PicSort = (typeof PIC_SORTS)[number];
export const PIC_ICONS = ["leaf", "sparkle", "cup", "heart", "info", "shield", "drop", "kidney", "pulse", "gut", "microscope", "chat", "board", "image", "shield-check"] as const;
export type PicIcon = (typeof PIC_ICONS)[number];

/** The two catalog tabs (ClickUp z8uq9mv5h4): Santé products (default) and Partner brands. Selected by ?tab=partner (absent = sante). */
export const PIC_TABS = ["sante", "partner"] as const;
export type PicTab = (typeof PIC_TABS)[number];
export type PicTabCounts = Record<PicTab, number>;

export type PicImage = { url: string; alt: string };
export type PicCategory = { slug: string; name: string; icon: PicIcon; count: number };
export type PicBanner = { title: string; description: string; image: PicImage | null; icon: PicIcon };
/** PIC display group on a catalog card (contract v1, ClickUp z8uq9mqc44): null for an ungrouped variant. The card's own slug is the representative variant. */
export type PicCardGroup = { slug: string; title: string; cue: string; count: number };
export type PicProduct = {
  slug: string; name: string; variant_label: string; packaging: string; short_description: string;
  image: PicImage | null; badge: "featured" | "new" | null; category: string; is_sample: boolean;
  group: PicCardGroup | null;
  /** PIC-PARTNER-BRANDS: a partner brand's card gets a small label; info_only has no PIM content yet; shop_url is the product's Santé shop page (validated again where it is drawn, lib/pic-shop.ts). */
  partner_brand: boolean; info_only: boolean; shop_url: string | null;
};
export type PicCatalog = { categories: PicCategory[]; selected: string; banner: PicBanner | null; products: PicProduct[]; total: number; tab: PicTab; tabs: PicTabCounts };
export type PicQuery = { category?: string; q?: string; sort?: PicSort; tab?: PicTab };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const icon = (v: unknown): PicIcon => ((PIC_ICONS as readonly string[]).includes(str(v)) ? (str(v) as PicIcon) : "leaf");
const image = (v: unknown): PicImage | null => (record(v) && str(v.url) ? { url: str(v.url), alt: str(v.alt) } : null);

function category(v: unknown): PicCategory | null {
  if (!record(v) || !str(v.slug) || !str(v.name)) return null;
  const count = typeof v.count === "number" && Number.isFinite(v.count) && v.count >= 0 ? Math.floor(v.count) : 0;
  return { slug: str(v.slug), name: str(v.name), icon: icon(v.icon), count };
}
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
/** The tab counts; a missing or malformed answer (an older backend) counts 0. */
const tabCounts = (v: unknown): PicTabCounts => (record(v) ? { sante: count(v.sante), partner: count(v.partner) } : { sante: 0, partner: 0 });
/** A missing, null or malformed group (an older backend) is an ungrouped card. */
function cardGroup(v: unknown): PicCardGroup | null {
  if (!record(v) || !str(v.slug) || !str(v.title)) return null;
  const count = typeof v.count === "number" && Number.isFinite(v.count) && v.count >= 0 ? Math.floor(v.count) : 0;
  return { slug: str(v.slug), title: str(v.title), cue: str(v.cue), count };
}
function product(v: unknown): PicProduct | null {
  if (!record(v) || !str(v.slug) || !str(v.name)) return null;
  const badge = v.badge === "featured" || v.badge === "new" ? v.badge : null;
  return {
    slug: str(v.slug), name: str(v.name), variant_label: str(v.variant_label), packaging: str(v.packaging),
    short_description: str(v.short_description), image: image(v.image), badge, category: str(v.category), is_sample: v.is_sample === true, group: cardGroup(v.group),
    partner_brand: v.partner_brand === true, info_only: v.info_only === true, shop_url: str(v.shop_url) || null,
  };
}

/** The published catalog: the category list, the selected category's banner and the products (search and sort applied by Django). */
export function picCatalog(args: Args & PicQuery, c: Calls): Promise<PackResult<{ catalog: PicCatalog }>> {
  const { category: slug, q, sort, tab, ...rest } = args;
  const payload: Record<string, unknown> = { ...rest };
  if (slug) payload.category = slug;
  if (q) payload.q = q;
  if (sort) payload.sort = sort;
  if (tab === "partner") payload.tab = tab; // Santé products is the default and is not sent
  return packPost("member/pic/catalog", payload, (b) => {
    if (!record(b) || !Array.isArray(b.categories) || !Array.isArray(b.products)) return null;
    const products = b.products.flatMap((x) => { const k = product(x); return k ? [k] : []; });
    const bn = record(b.banner) && str(b.banner.title) ? { title: str(b.banner.title), description: str(b.banner.description), image: image(b.banner.image), icon: icon(b.banner.icon) } : null;
    return {
      catalog: {
        categories: b.categories.flatMap((x) => { const k = category(x); return k ? [k] : []; }),
        selected: str(b.selected) || "all",
        banner: bn,
        products,
        tab: b.tab === "partner" ? "partner" : "sante",
        tabs: tabCounts(b.tabs),
        total: typeof b.total === "number" && Number.isFinite(b.total) && b.total >= 0 ? Math.floor(b.total) : products.length,
      },
    };
  }, c);
}
