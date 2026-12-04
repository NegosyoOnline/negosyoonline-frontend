/* The member Product Information Center detail pages (ClickUp z8uq9mq1uk; backend contract "PIC member read API" sections 2 to 5): the
   product page, a health topic in its context, its research list and one Distributor's Corner module. Same rules as src/lib/education-flow.ts:
   a dead session clears the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 (a draft, another site's,
   a missing slug, or a topic whose relation is not published) is the neutral page; a 403 on a Distributor's Corner module is the
   "not available for your account" page (status 403); a read that fails shows "try again". Product pages keep Products active in the menu. */
import { lockedHome, session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { htmlResponse, type Markup } from "./html.ts";
import type { PackResult } from "./pack-api.ts";
import { DISTRIBUTOR_MODULES, distributorModule, productDetail, productResearch, productTopic, type DistributorModule, type ResearchQuery } from "./pic-detail-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { PIC_SCRIPTS, PIC_STYLES, PIC_SLUG, detailContent, tabOf } from "../views/sante/pic-detail.ts";
import { moduleContent, noAccessContent, researchContent, topicContent } from "../views/sante/pic-detail-pages.ts";

const args = (d: Dash) => ({ host: d.call.host, token: d.call.member_token });

async function gate(d: Dash): Promise<{ name: string } | { response: Response }> {
  const s = await session(d);
  if ("response" in s) return s;
  const locked = await lockedHome(d);
  return locked ? { response: locked } : { name: s.member.full_name };
}

function document(d: Dash, name: string, title: string, content: Markup, status = 200): Response {
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title, member: name, current: "products", content, scripts: PIC_SCRIPTS, styles: PIC_STYLES }), status);
}

function ended(d: Dash, r: Exclude<PackResult<unknown>, { state: "ok" }>): Response {
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  if (r.state === "unavailable") return neutralNotFound();
  return tryAgain();
}

const text = (v: string | null, max = 80): string | undefined => (v && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v) ? v : undefined);

/** GET /dashboard/products/<slug>/ (?tab=). */
export async function picDetailPage(d: Dash, slug: string): Promise<Response> {
  if (!PIC_SLUG.test(slug)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await productDetail({ ...args(d), slug }, d.calls);
  if (r.state !== "ok") return ended(d, r);
  const tab = tabOf(r.product, new URL(d.call.request.url).searchParams.get("tab"));
  return document(d, g.name, r.product.name, detailContent(r.product, tab));
}

/** GET /dashboard/products/<slug>/wellness/<topic>/. */
export async function picTopicPage(d: Dash, slug: string, topic: string): Promise<Response> {
  if (!PIC_SLUG.test(slug) || !PIC_SLUG.test(topic)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await productTopic({ ...args(d), slug, topic }, d.calls);
  if (r.state !== "ok") return ended(d, r);
  return document(d, g.name, `${r.topic.topic.name} | ${r.topic.product.name}`, topicContent(slug, r.topic));
}

function researchQuery(url: URL): ResearchQuery {
  const q: ResearchQuery = {};
  const p = url.searchParams;
  const set = (k: Exclude<keyof ResearchQuery, "page">) => { const v = text(p.get(k)); if (v) q[k] = v; };
  (["topic", "ingredient", "year", "study_type", "scope"] as const).forEach(set);
  const page = Number(p.get("page"));
  if (Number.isInteger(page) && page > 1 && page <= 1000) q.page = page;
  return q;
}

/** GET /dashboard/products/<slug>/research/ (?topic=&ingredient=&year=&study_type=&scope=&page=). */
export async function picResearchPage(d: Dash, slug: string): Promise<Response> {
  if (!PIC_SLUG.test(slug)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const query = researchQuery(new URL(d.call.request.url));
  const [p, r] = await Promise.all([productDetail({ ...args(d), slug }, d.calls), productResearch({ ...args(d), slug, query }, d.calls)]);
  if (p.state !== "ok") return ended(d, p);
  if (r.state !== "ok") return ended(d, r);
  return document(d, g.name, `Science & Research | ${p.product.name}`, researchContent(slug, p.product.name, r.research, query));
}

/** GET /dashboard/products/<slug>/distributor/<module>/. The backend decides who may open it: a 403 is the "not available" page. */
export async function picModulePage(d: Dash, slug: string, module: string): Promise<Response> {
  if (!PIC_SLUG.test(slug) || !(DISTRIBUTOR_MODULES as readonly string[]).includes(module)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const query = researchQuery(new URL(d.call.request.url));
  const [p, r] = await Promise.all([productDetail({ ...args(d), slug }, d.calls), distributorModule({ ...args(d), slug, module: module as DistributorModule }, d.calls)]);
  if (p.state !== "ok") return ended(d, p);
  if (r.state === "refused" && r.status === 403) return document(d, g.name, "Not available", noAccessContent(slug, p.product.name), 403);
  if (r.state !== "ok") return ended(d, r);
  return document(d, g.name, `${p.product.name}`, moduleContent(slug, p.product.name, r.data, query));
}
