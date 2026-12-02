/* The member's Product education calls to Django (backend apps/education, POST /storefront/v1/member/product-articles/ and
   .../product-articles/<id>/, with {host, token}). Same rules as src/lib/training-api.ts: the member session travels as data; a 404 is
   "unavailable" (the article is a draft, is another site's or is gone; members are off; the host is not served); a 401 is "refused";
   anything else is "failed". Every field is read defensively: an article or a block the page cannot draw is left out, never
   half-drawn. The body is plain blocks (heading, text, image); no HTML is ever read from them. */
import { packPost, type Calls, type PackResult } from "./pack-api.ts";

type Args = { host: string; token: string };

export type ArticleCard = { id: string; title: string; summary: string; cover_url: string; product: { name: string; category: string } };
export type Block =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "image"; image_url: string; alt: string; caption: string };
export type Article = ArticleCard & { body: Block[]; updated_at: string };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function card(v: unknown): ArticleCard | null {
  if (!record(v) || !str(v.id) || !str(v.title) || !record(v.product) || !str(v.product.name)) return null;
  return { id: str(v.id), title: str(v.title), summary: str(v.summary), cover_url: str(v.cover_url), product: { name: str(v.product.name), category: str(v.product.category) } };
}
function block(v: unknown): Block[] {
  if (!record(v)) return [];
  if ((v.type === "heading" || v.type === "text") && str(v.text)) return [{ type: v.type, text: str(v.text) }];
  if (v.type === "image" && str(v.image_url)) return [{ type: "image", image_url: str(v.image_url), alt: str(v.alt), caption: str(v.caption) }];
  return [];
}

/** The published articles, in the owner's order. */
export function memberArticles(args: Args, c: Calls): Promise<PackResult<{ articles: ArticleCard[] }>> {
  return packPost("member/product-articles", args, (b) => {
    if (!record(b) || !Array.isArray(b.articles)) return null;
    return { articles: b.articles.flatMap((x) => { const k = card(x); return k ? [k] : []; }) };
  }, c);
}

/** One published article; a draft, another site's or a missing one is "unavailable". */
export function memberArticle(args: Args & { id: string }, c: Calls): Promise<PackResult<{ article: Article }>> {
  const { id, ...rest } = args;
  return packPost(`member/product-articles/${encodeURIComponent(id)}`, rest, (b) => {
    const k = card(b);
    if (!k || !record(b)) return null;
    return { article: { ...k, body: Array.isArray(b.body) ? b.body.flatMap(block) : [], updated_at: str(b.updated_at) } };
  }, c);
}
