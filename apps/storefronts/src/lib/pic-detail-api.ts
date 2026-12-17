/* The member Product Information Center detail calls to Django (ClickUp z8uq9mq1uk, PIC FE-2; contract "PIC member read API", sections 2 to 5):
   POST /storefront/v1/member/pic/products/<slug>/, .../topics/<topic>/, .../research/ and .../distributor/<module>/, with {host, token}.
   Same rules as src/lib/education-api.ts: the member session travels as data; a 404 is "unavailable" (a draft, another site's or a missing
   slug); a 401 is "refused"; a 403 on a Distributor's Corner module is "refused" with status 403 (backend-enforced, the page says so);
   anything else is "failed". Every field is read defensively: a section the page cannot draw is left out (null or empty), never half-drawn,
   and the page hides it. Text is plain text (no HTML is ever read); long text is blocks {type: p|h|list}. No price, stock or cart is read. */
import { packPost, type Calls, type PackResult } from "./pack-api.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import { asset as mediaAsset, type MediaAsset } from "./media-api.ts";

type Args = { host: string; token: string };

export type Img = { url: string; alt: string };
export type TextBlock = { type: "p"; text: string } | { type: "h"; text: string } | { type: "list"; items: string[] };
export type Order = { url: string | null; enabled: boolean; note: string; /** BE-4: true when the member's own Santé referral code is already in the url; a missing key counts as false. */ ref_applied?: boolean };
export type Topic = { slug: string; name: string; icon: string; summary: string; reviewed: boolean };
export type Ingredient = { slug: string; name: string; image: Img | null; short: string; detail: TextBlock[]; role: string; precautions: string };
export type NutritionRow = { label: string; amount: string; unit: string; dv: string };
export type Nutrition = { serving_size: string; servings: string; rows: NutritionRow[]; label_image: Img | null };
/** A video of the product (contract S v3): a link to the video, never a stored file; the page decides how it may be played (views/sante/pic-video.ts). */
export type Video = { title: string; description: string; url: string; poster: Img | null; transcript: string };
export type Step = { n: number; title: string; text: string; image: Img | null; video: Video | null };
export type Certification = { name: string; issuer: string; number: string; issued: string; expires: string; verify_url: string; logo: Img | null; scope: "product" | "facility" };
export type Scope = "finished_product" | "ingredient" | "nutrient" | "plant_source" | "different_formulation" | "general";
export type ResearchCard = {
  id: string; title: string; year: string; authors: string; journal: string; study_type: string; scope: Scope | ""; subject: string;
  topics: string[]; summary: string; findings: string; limitations: string; links: { doi: string; pubmed: string; url: string; document: string };
  /** What the published product link says about this study (spec 23), kept apart from the study's own summary; null when there is none. */
  relevance: { interpretation: TextBlock[]; scope: string; limitations: string } | null;
};
export type Related = { slug: string; name: string; variant_label: string; packaging: string; image: Img | null };
export type Download = { title: string; type: string; size_bytes: number; url: string };
export type StoreArticle = { id: string; title: string; summary: string; cover_url: string };
export const DISTRIBUTOR_MODULES = ["qa", "guide", "research", "marketing", "claims"] as const;
export type DistributorModule = (typeof DISTRIBUTOR_MODULES)[number];

/** PIC display group of a variant (contract v1, ClickUp z8uq9mqc44). `items` are live members only and include `selected`; null when the variant is in no live group (or an older backend sends none). */
export type GroupOption = { key: string; label: string };
export type GroupOptionGroup = { key: string; label: string; values: GroupOption[] };
export type GroupItem = { slug: string; options: Record<string, string> };
export type Group = { slug: string; title: string; description: string; selected: string; default: string; option_groups: GroupOptionGroup[]; items: GroupItem[] };

export type Detail = {
  slug: string; name: string; variant_label: string; packaging: string; tagline: string; short_description: string; is_sample: boolean;
  category: { slug: string; name: string };
  breadcrumbs: string[];
  gallery: { url: string; alt: string; kind: string }[];
  videos: (Video & { featured: boolean })[];
  highlights: string[];
  advantages: string[];
  /** The photo of the actual nutrition facts label (PIM "nutrition_facts_image", inherited by variants; the backend names its alt "<product> nutrition facts"); null when there is none. */
  nutrition_facts_image: Img | null;
  quick_facts: { label: string; value: string; icon: string }[];
  order: Order;
  about: { blocks: TextBlock[]; image: Img | null } | null;
  health: { intro: string; topics: Topic[] } | null;
  ingredients: { cards: Ingredient[]; full_list: string; nutrition: Nutrition | null; dietary: string[] } | null;
  usage: { steps: Step[]; recommended: string; storage: string; precautions: string[] } | null;
  quality: { blocks: TextBlock[]; certifications: Certification[] } | null;
  research: { summary: string; count: number; publications: ResearchCard[] } | null;
  faqs: { q: string; a: TextBlock[]; category: string }[];
  distributor: { tiles: DistributorModule[] } | null;
  downloads: Download[];
  related: Related[];
  store_articles: StoreArticle[];
  group: Group | null;
  /** PIC-PARTNER-BRANDS (ClickUp z8uq9mv5h4): a partner brand; info_only has no PIM content yet (Nutrition Facts and How to Use then show "Details coming soon"); shop_url is the Santé shop page ("View on Santé shop"). */
  partner_brand: boolean; info_only: boolean; shop_url: string | null;
  /** The product's Media Library (backend `media_library`): the member Media Library's asset shape, one per photo or video, with the editor's caption and new flag. */
  media_library: MediaAsset[];
};

export type TopicDetail = {
  product: { slug: string; name: string; category: { slug: string; name: string } | null }; topic: { slug: string; name: string; icon: string };
  intro: string; why_it_matters: string; nutrients: { name: string; note: string }[]; research_says: { text: string; scope: string }[];
  evidence: { types: string[]; limitations: string; establishes_product_benefit: boolean } | null;
  practical: TextBlock[]; talking_guide: { q: string; a: string }[] | null; precautions: string[]; claims_to_avoid: string[] | null;
  references: ResearchCard[]; related_topics: { slug: string; name: string; icon: string }[];
};

export type ProductRef = { slug: string; name: string };
export type ResearchPage = { product: ProductRef; publications: ResearchCard[]; total: number; page: number; filters: Record<"topics" | "ingredients" | "years" | "study_types" | "scopes", FilterOption[]> };
/** One filter choice: `value` is what the API takes back, `label` what the member reads. */
export type FilterOption = { value: string; label: string };

export type ModuleData =
  | { module: "qa"; items: { question: string; response: string; explanation: string; topic: string; source: string }[] }
  | { module: "guide"; sections: { title: string; blocks: TextBlock[] }[] }
  | { module: "research"; research: ResearchPage }
  | { module: "marketing"; items: { title: string; type: string; thumb: Img | null; description: string; size_bytes: number; preview_url: string; download_url: string; copy_text: string }[] }
  | { module: "claims"; approved: string[]; recommended: string[]; needs_context: string[]; avoid: string[]; disclaimers: string[] };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] => list(v).map(str).filter(Boolean);
/** Filter choices as the API sends them: plain strings, numbers (years) or {slug, name} (topics, ingredients). */
const options = (v: unknown): FilterOption[] => list(v).flatMap((o) => {
  if (record(o)) return str(o.slug) ? [{ value: str(o.slug), label: str(o.name) || str(o.slug) }] : [];
  const t = typeof o === "number" ? String(o) : str(o);
  return t ? [{ value: t, label: t }] : [];
});
/** The page of this site that relays a restricted file (src/app/dashboard/pic-files): the API names it as a relative route
    (/member/pic/files/<id>/download|preview/), which only a POST with the member session can open, so the browser never sees it. */
export const PIC_FILES_PATH = "/dashboard/pic-files/";
const FILE_ROUTE = /^\/member\/pic\/files\/(\d{1,10})\/(download|preview)\/$/;
const fileHref = (url: string): string => {
  const m = FILE_ROUTE.exec(url);
  if (m) return `${PIC_FILES_PATH}${m[1]}/${m[2]}/`;
  return url.startsWith("/member/") ? "" : url; // an API route this page cannot relay is dropped, never printed
};
const rec = (v: unknown): Record<string, unknown> => (record(v) ? v : {});

function img(v: unknown): Img | null {
  return record(v) && str(v.url) ? { url: str(v.url), alt: str(v.alt) } : null;
}
export function blocks(v: unknown): TextBlock[] {
  return list(v).flatMap((b): TextBlock[] => {
    if (!record(b)) return [];
    if ((b.type === "p" || b.type === "h") && str(b.text)) return [{ type: b.type, text: str(b.text) }];
    if (b.type === "list") { const items = strings(b.items); return items.length ? [{ type: "list", items }] : []; }
    return [];
  });
}
/** One video as the API sends it; without a title and a link there is nothing to draw, so it is left out. */
function video(v: unknown): Video | null {
  if (!record(v) || !str(v.url) || !str(v.title)) return null;
  return { title: str(v.title), description: str(v.description), url: str(v.url), poster: img(v.poster), transcript: str(v.transcript) };
}
function order(v: unknown): Order {
  const o = rec(v);
  const url = str(o.url);
  return { url: o.enabled === true && url ? url : null, enabled: o.enabled === true && url !== "", note: str(o.note), ref_applied: o.ref_applied === true };
}
function topic(v: unknown): Topic[] {
  return record(v) && str(v.slug) && str(v.name) ? [{ slug: str(v.slug), name: str(v.name), icon: str(v.icon), summary: str(v.summary), reviewed: v.reviewed === true }] : [];
}
const SCOPES = new Set(["finished_product", "ingredient", "nutrient", "plant_source", "different_formulation", "general"]);
export function researchCard(v: unknown): ResearchCard[] {
  if (!record(v) || !str(v.title)) return [];
  const l = rec(v.links);
  return [{
    id: str(v.id), title: str(v.title), year: str(v.year), authors: str(v.authors), journal: str(v.journal), study_type: str(v.study_type),
    scope: SCOPES.has(str(v.scope)) ? (str(v.scope) as Scope) : "", subject: str(v.subject), topics: strings(v.topics), summary: str(v.summary),
    findings: str(v.findings), limitations: str(v.limitations), relevance: relevance(v.product_relevance), links: { doi: str(l.doi), pubmed: str(l.pubmed), url: str(l.url), document: str(l.document) },
  }];
}
function relevance(v: unknown): ResearchCard["relevance"] {
  if (!record(v)) return null;
  const interpretation = blocks(v.interpretation);
  const limitations = str(v.limitations);
  return interpretation.length || limitations ? { interpretation, scope: str(v.evidence_scope), limitations } : null;
}
function researchPage(b: unknown): ResearchPage | null {
  if (!record(b) || !Array.isArray(b.publications)) return null;
  const f = rec(b.filters);
  const pr = rec(b.product);
  return {
    product: { slug: str(pr.slug), name: str(pr.name) },
    publications: b.publications.flatMap(researchCard), total: num(b.total), page: Math.max(1, num(b.page)),
    filters: { topics: options(f.topics), ingredients: options(f.ingredients), years: options(f.years), study_types: options(f.study_types), scopes: options(f.scopes) },
  };
}

/** A group the page can draw: a slug, a title, the selected slug among the items, and every item naming one existing value of each option group. Anything else is dropped (the page then shows the variant alone). */
function group(v: unknown): Group | null {
  if (!record(v) || !str(v.slug) || !str(v.title)) return null;
  const option_groups = list(v.option_groups).flatMap((g): GroupOptionGroup[] => {
    if (!record(g) || !str(g.key) || !str(g.label)) return [];
    const values = list(g.values).flatMap((o) => (record(o) && str(o.key) && str(o.label) ? [{ key: str(o.key), label: str(o.label) }] : []));
    return values.length ? [{ key: str(g.key), label: str(g.label), values }] : [];
  });
  const items = list(v.items).flatMap((i): GroupItem[] => {
    if (!record(i) || !str(i.slug)) return [];
    const o = rec(i.options);
    const options: Record<string, string> = {};
    for (const og of option_groups) {
      const val = str(o[og.key]);
      if (!og.values.some((x) => x.key === val)) return [];
      options[og.key] = val;
    }
    return [{ slug: str(i.slug), options }];
  });
  const selected = str(v.selected);
  if (!items.some((i) => i.slug === selected)) return null;
  return { slug: str(v.slug), title: str(v.title), description: str(v.description), selected, default: str(v.default), option_groups, items };
}

function detail(b: unknown): Detail | null {
  if (!record(b) || !str(b.slug) || !str(b.name)) return null;
  const cat = rec(b.category);
  const about = record(b.about) ? { blocks: blocks(b.about.blocks), image: img(b.about.image) } : null;
  const health = record(b.health) ? { intro: str(b.health.intro), topics: list(b.health.topics).flatMap(topic) } : null;
  const ing = record(b.ingredients) ? b.ingredients : null;
  const nut = ing && record(ing.nutrition) ? ing.nutrition : null;
  const use = record(b.usage) ? b.usage : null;
  const qual = record(b.quality) ? b.quality : null;
  const res = record(b.research) ? b.research : null;
  const dist = record(b.distributor) ? b.distributor : null;
  const tiles = dist ? strings(dist.tiles).filter((t): t is DistributorModule => (DISTRIBUTOR_MODULES as readonly string[]).includes(t)) : [];
  return {
    slug: str(b.slug), name: str(b.name), variant_label: str(b.variant_label), packaging: str(b.packaging), tagline: str(b.tagline),
    short_description: str(b.short_description), is_sample: b.is_sample === true,
    category: { slug: str(cat.slug), name: str(cat.name) },
    breadcrumbs: list(b.breadcrumbs).map((c) => str(rec(c).label)).filter(Boolean),
    gallery: list(b.gallery).flatMap((g) => { const i = img(g); return i ? [{ ...i, kind: str(rec(g).kind) }] : []; }),
    media_library: list(b.media_library).flatMap(mediaAsset),
    videos: list(b.videos).flatMap((x) => { const vd = video(x); return vd ? [{ ...vd, featured: rec(x).featured === true }] : []; }),
    highlights: strings(b.highlights).slice(0, 5),
    advantages: strings(b.advantages).slice(0, 12),
    nutrition_facts_image: img(b.nutrition_facts_image),
    quick_facts: list(b.quick_facts).flatMap((q) => (record(q) && str(q.label) && str(q.value) ? [{ label: str(q.label), value: str(q.value), icon: str(q.icon) }] : [])),
    order: order(b.order),
    about: about && (about.blocks.length || about.image) ? about : null,
    health: health && health.topics.length ? health : null,
    ingredients: ing ? {
      cards: list(ing.cards).flatMap((c) => (record(c) && str(c.name) ? [{ slug: str(c.slug), name: str(c.name), image: img(c.image), short: str(c.short), detail: blocks(c.detail_blocks), role: str(c.role), precautions: str(c.precautions) }] : [])),
      full_list: str(ing.full_list),
      nutrition: nut ? {
        serving_size: str(nut.serving_size), servings: str(nut.servings), label_image: img(nut.label_image),
        rows: list(nut.rows).flatMap((r) => (record(r) && str(r.label) ? [{ label: str(r.label), amount: str(r.amount), unit: str(r.unit), dv: str(r.dv) }] : [])),
      } : null,
      dietary: strings(ing.dietary),
    } : null,
    usage: use ? {
      steps: list(use.steps).flatMap((s, i) => (record(s) && (str(s.title) || str(s.text) || video(s.video)) ? [{ n: num(s.n) || i + 1, title: str(s.title), text: str(s.text), image: img(s.image), video: video(s.video) }] : [])),
      recommended: str(use.recommended), storage: str(use.storage), precautions: strings(use.precautions),
    } : null,
    quality: qual ? {
      blocks: blocks(qual.blocks),
      certifications: list(qual.certifications).flatMap((c) => (record(c) && str(c.name) ? [{
        name: str(c.name), issuer: str(c.issuer), number: str(c.number), issued: str(c.issued), expires: str(c.expires), verify_url: str(c.verify_url), logo: img(c.logo),
        scope: c.scope === "facility" ? "facility" as const : "product" as const,
      }] : [])),
    } : null,
    research: res ? { summary: str(res.summary), count: num(res.count), publications: list(res.publications).flatMap(researchCard) } : null,
    faqs: list(b.faqs).flatMap((f) => (record(f) && str(f.q) ? [{ q: str(f.q), a: blocks(f.a_blocks), category: str(f.category) }] : [])),
    distributor: dist && tiles.length ? { tiles } : null,
    downloads: list(b.downloads).flatMap((d) => (record(d) && str(d.title) && str(d.url) ? [{ title: str(d.title), type: str(d.type), size_bytes: num(d.size_bytes), url: fileHref(str(d.url)) }] : [])),
    related: list(b.related).flatMap((r) => (record(r) && str(r.slug) && str(r.name) ? [{ slug: str(r.slug), name: str(r.name), variant_label: str(r.variant_label), packaging: str(r.packaging), image: img(r.image) }] : [])),
    store_articles: list(b.store_articles).flatMap((a) => (record(a) && str(a.id) && str(a.title) ? [{ id: str(a.id), title: str(a.title), summary: str(a.summary), cover_url: str(a.cover_url) }] : [])),
    group: group(b.group),
    partner_brand: b.partner_brand === true, info_only: b.info_only === true, shop_url: str(b.shop_url) || null,
  };
}

const base = (slug: string): string => `member/pic/products/${encodeURIComponent(slug)}`;

/** One published product; a draft, another site's or a missing slug is "unavailable". */
export function productDetail(args: Args & { slug: string }, c: Calls): Promise<PackResult<{ product: Detail }>> {
  const { slug, ...rest } = args;
  return packPost(base(slug), rest, (b) => { const d = detail(b); return d ? { product: d } : null; }, c);
}

/** A health topic in the product's context; "unavailable" unless the product-topic relation is published. */
export function productTopic(args: Args & { slug: string; topic: string }, c: Calls): Promise<PackResult<{ topic: TopicDetail }>> {
  const { slug, topic: t, ...rest } = args;
  return packPost(`${base(slug)}/topics/${encodeURIComponent(t)}`, rest, (b) => {
    if (!record(b) || !record(b.topic) || !str(b.topic.name) || !record(b.product)) return null;
    const e = record(b.evidence) ? b.evidence : null;
    const td: TopicDetail = {
      product: { slug: str(b.product.slug), name: str(b.product.name), category: record(b.product.category) && str(b.product.category.name) ? { slug: str(b.product.category.slug), name: str(b.product.category.name) } : null }, topic: { slug: str(b.topic.slug), name: str(b.topic.name), icon: str(b.topic.icon) },
      intro: str(b.intro), why_it_matters: str(b.why_it_matters),
      nutrients: list(b.nutrients).flatMap((n) => (record(n) && str(n.name) ? [{ name: str(n.name), note: str(n.note) }] : [])),
      research_says: list(b.research_says).flatMap((r) => (record(r) && str(r.text) ? [{ text: str(r.text), scope: str(r.scope) }] : [])),
      evidence: e ? { types: strings(e.types), limitations: str(e.limitations), establishes_product_benefit: e.establishes_product_benefit === true } : null,
      practical: blocks(b.practical),
      talking_guide: Array.isArray(b.talking_guide) ? b.talking_guide.flatMap((g) => (record(g) && str(g.q) ? [{ q: str(g.q), a: str(g.a) }] : [])) : null,
      precautions: strings(b.precautions),
      claims_to_avoid: Array.isArray(b.claims_to_avoid) ? strings(b.claims_to_avoid) : null,
      references: list(b.references).flatMap(researchCard),
      related_topics: list(b.related_topics).flatMap((r) => (record(r) && str(r.slug) && str(r.name) ? [{ slug: str(r.slug), name: str(r.name), icon: str(r.icon) }] : [])),
    };
    return { topic: td };
  }, c);
}

export type ResearchQuery = { topic?: string; ingredient?: string; year?: string; study_type?: string; scope?: string; page?: number };

/** The product's research records (contract section 4), filtered and paged. */
export function productResearch(args: Args & { slug: string; query: ResearchQuery }, c: Calls): Promise<PackResult<{ research: ResearchPage }>> {
  const { slug, query, ...rest } = args;
  return packPost(`${base(slug)}/research`, { ...rest, ...query }, (b) => { const r = researchPage(b); return r ? { research: r } : null; }, c);
}

/** One Distributor's Corner module. A member who is not a distributor gets a 403 ("refused", status 403). */
export function distributorModule(args: Args & { slug: string; module: DistributorModule }, c: Calls): Promise<PackResult<{ data: ModuleData; product: ProductRef }>> {
  const { slug, module, ...rest } = args;
  return packPost(`${base(slug)}/distributor/${module}`, rest, (b): { data: ModuleData; product: ProductRef } | null => {
    if (!record(b)) return null;
    const pr = rec(b.product);
    const product = { slug: str(pr.slug) || slug, name: str(pr.name) };
    const one = (data: ModuleData | null) => (data ? { data, product } : null);
    if (module === "qa") return one({ module, items: list(b.items).flatMap((i) => (record(i) && str(i.question) && str(i.response) ? [{ question: str(i.question), response: str(i.response), explanation: str(i.explanation), topic: str(i.topic), source: str(i.source) }] : [])) });
    if (module === "guide") return one({ module, sections: list(b.sections).flatMap((s) => (record(s) && str(s.title) ? [{ title: str(s.title), blocks: blocks(s.blocks) }] : [])) });
    if (module === "research") { const r = researchPage(b); return one(r ? { module, research: r } : null); }
    if (module === "marketing") {
      return one({ module, items: list(b.items).flatMap((i) => (record(i) && str(i.title) ? [{ title: str(i.title), type: str(i.type), thumb: typeof i.thumb === "string" && i.thumb ? { url: i.thumb, alt: "" } : img(i.thumb), description: str(i.description), size_bytes: num(i.size_bytes), preview_url: fileHref(str(i.preview_url)), download_url: fileHref(str(i.download_url)), copy_text: str(i.copy_text) }] : [])) });
    }
    return one({ module: "claims", approved: strings(b.approved), recommended: strings(b.recommended), needs_context: strings(b.needs_context), avoid: strings(b.avoid), disclaimers: strings(b.disclaimers) });
  }, c);
}

export type PicFile = { state: "ok"; bytes: ArrayBuffer; type: string; disposition: string } | { state: "refused"; status: number } | { state: "unavailable" } | { state: "failed" };

/** A restricted file's bytes (contract D2): POST /member/pic/files/<id>/download|preview/ with {host, token}, fetched here and sent on. */
export async function picFile(args: Args & { id: string; part: "download" | "preview" }, c: Calls): Promise<PicFile> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: a PIC file could not be read: ${reason}`));
  if (!args.host || !args.token || c.env.secret.length < SECRET_MIN_LENGTH) return { state: "failed" };
  try {
    const response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/pic/files/${encodeURIComponent(args.id)}/${args.part}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, "Content-Type": "application/json", Accept: "*/*" },
      body: JSON.stringify({ host: args.host, token: args.token }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 404) return { state: "unavailable" };
    if (response.status === 401 || response.status === 403) return { state: "refused", status: response.status };
    if (response.status !== 200) {
      log(`the API answered ${response.status}`);
      return { state: "failed" };
    }
    return { state: "ok", bytes: await response.arrayBuffer(), type: response.headers.get("content-type") ?? "", disposition: response.headers.get("content-disposition") ?? "" };
  } catch {
    log("the file could not be read");
    return { state: "failed" };
  }
}
