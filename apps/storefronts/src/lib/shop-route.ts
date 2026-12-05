/* What the shop routes share: a served Santé site (else the neutral 404) and the same-site check on every post. */
import { fetchPack } from "./django.ts";
import { callFor, forbidden, postIsSameOrigin } from "./member.ts";
import { fetchCatalog } from "./shop-api.ts";
import { readCart } from "./shop-cart.ts";
import { readPost } from "./checkout-flow.ts";
import { siteFor } from "./site.ts";
import { shopOf, type Shop } from "./shop-flow.ts";
import { neutralNotFound } from "../views/neutral.ts";

export async function shopFor(request: Request, early: Early = {}): Promise<Shop | null> {
  /* A page that always reads the catalog (and, for a product, the pack) starts those reads with the site read: they are keyed by the
     host alone and change nothing, and their answers are dropped when the host is not a served site. The quote is never started early:
     it counts against a visitor's limit, so it only follows a catalog that answered. */
  const call = callFor(request);
  const catalog = early.catalog === "always" || (early.catalog === "cart" && readCart(request).length > 0) ? fetchCatalog(call.host, { env: call.env }) : undefined;
  const pack = early.pack ? fetchPack(call.host, call.env).catch(() => null) : undefined;
  const site = await siteFor(request);
  return site ? { ...shopOf(request, site, call), catalog, pack } : null;
}

/** What a page starts with the site read: "always" the catalog, "cart" the catalog only when the basket has lines, the pack. */
export type Early = { catalog?: "always" | "cart"; pack?: boolean };

export async function shopGet(request: Request, run: (s: Shop) => Promise<Response>, early: Early = {}): Promise<Response> {
  const s = await shopFor(request, early);
  return s ? run(s) : neutralNotFound();
}

/** A post: from this host only, read as text fields and an optional proof file. A post the page does not know is the neutral 404. */
export async function shopPost(request: Request, run: (s: Shop, text: Record<string, string>, proof: File | null) => Promise<Response | null>): Promise<Response> {
  const s = await shopFor(request);
  if (!s) return neutralNotFound();
  if (!postIsSameOrigin(request)) return forbidden();
  const posted = await readPost(request);
  if (!posted) return neutralNotFound();
  return (await run(s, posted.text, posted.proof)) ?? neutralNotFound();
}

export const others = { PUT: neutralNotFound, PATCH: neutralNotFound, DELETE: neutralNotFound, OPTIONS: neutralNotFound };
