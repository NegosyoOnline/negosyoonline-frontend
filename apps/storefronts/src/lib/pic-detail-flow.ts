/* The member Product Information Center detail pages (ClickUp z8uq9mq1uk; backend contract "PIC member read API" sections 2 to 5): the
   product page, a health topic in its context, its research list and one Distributor's Corner module. Same rules as src/lib/education-flow.ts:
   a dead session clears the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 (a draft, another site's,
   a missing slug, or a topic whose relation is not published) is the neutral page; a 403 on a Distributor's Corner module is the
   "not available for your account" page (status 403); a read that fails shows "try again". Product pages keep Products active in the menu. */
import { appPromptFor } from "./app-prompt.ts";
import { startGate, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { htmlResponse, type Markup } from "./html.ts";
import type { PackResult } from "./pack-api.ts";
import { DISTRIBUTOR_MODULES, distributorModule, picFile, productDetail, productResearch, productTopic, type DistributorModule, type ResearchQuery } from "./pic-detail-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { productMediaPage } from "./pic-media.ts";
import { fragment } from "../views/sante/media.ts";
import { appLinks } from "../views/sante/app-links.ts";
import { mobileAppsFor } from "./env.ts";
import { isAffiliate } from "./django.ts";
import { PIC_SCRIPTS, PIC_STYLES, PIC_SLUG, detailContent, mediaWhere, tabOf } from "../views/sante/pic-detail.ts";
import { fileNoticeContent, moduleContent, noAccessContent, researchContent, topicContent } from "../views/sante/pic-detail-pages.ts";

const args = (d: Dash) => ({ host: d.call.host, token: d.call.member_token });

async function gate(d: Dash): Promise<{ name: string } | { response: Response }> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate keeps Products and Academy (AFFILIATE-MENU) // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate0.session;
  if ("response" in s) return s;
  const locked = await gate0.lock;
  return locked ? { response: locked } : { name: s.member.full_name };
}

function document(d: Dash, name: string, title: string, content: Markup, status = 200): Response {
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title, member: name, current: "products", content, scripts: PIC_SCRIPTS, styles: PIC_STYLES }), status);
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
  const params = new URL(d.call.request.url).searchParams;
  if (params.get("fragment") === "1") { // the Media Library's in-place "Load 12 more" (js/pack-media.js), the same answer as the Partnership tab's
    const page = productMediaPage(r.product.media_library, params);
    return htmlResponse(fragment(page.f, page.list.items, page.offset + page.list.items.length, page.list.count, page.list.next_offset, mediaWhere(r.product.slug).href));
  }
  const tab = tabOf(r.product, params.get("tab"));
  return document(d, g.name, r.product.group ? r.product.group.title : r.product.name, detailContent(r.product, tab, params, appLinks(d.appUrl ?? mobileAppsFor(d.call.request)), d.call.request.headers.get("user-agent") ?? "", isAffiliate(d.member)));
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

/** GET /dashboard/products/<slug>/research/ (?topic=&ingredient=&year=&study_type=&scope=&page=). One call: the answer carries the product's name. */
export async function picResearchPage(d: Dash, slug: string): Promise<Response> {
  if (!PIC_SLUG.test(slug)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const query = researchQuery(new URL(d.call.request.url));
  const r = await productResearch({ ...args(d), slug, query }, d.calls);
  if (r.state !== "ok") return ended(d, r);
  const name = r.research.product.name || "Product";
  return document(d, g.name, `Science & Research | ${name}`, researchContent(slug, name, r.research, query));
}

/** GET /dashboard/products/<slug>/distributor/<module>/. The backend decides who may open it: a 403 is the "not available" page. One call. */
export async function picModulePage(d: Dash, slug: string, module: string): Promise<Response> {
  if (!PIC_SLUG.test(slug) || !(DISTRIBUTOR_MODULES as readonly string[]).includes(module)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const query = researchQuery(new URL(d.call.request.url));
  const r = await distributorModule({ ...args(d), slug, module: module as DistributorModule }, d.calls);
  if (r.state === "refused" && r.status === 403) return document(d, g.name, "Not available", noAccessContent(slug), 403);
  if (r.state !== "ok") return ended(d, r);
  const name = r.product.name || "Product";
  return document(d, g.name, name, moduleContent(slug, name, r.data, query));
}

/** Only the types the backend's private store holds are sent on as they are; anything else is a plain download, never shown on this origin. */
const SAFE_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const DISPOSITION = /^(?:attachment|inline)(?:; filename="[^"\\\r\n]{1,200}")?$/;

/** GET /dashboard/pic-files/<id>/<download|preview>/: a restricted file, fetched with the member session and sent on with its own type and
    name. The token never reaches the browser. 403 is the "not available" page, a file store that is down is "File not available right now" (503). */
export async function picFilePage(d: Dash, id: string, part: string): Promise<Response> {
  if (!/^\d{1,10}$/.test(id) || (part !== "download" && part !== "preview")) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await picFile({ ...args(d), id, part }, d.calls);
  if (r.state === "ok") {
    const mime = r.type.split(";")[0].trim().toLowerCase();
    const safe = SAFE_TYPES.has(mime);
    const type = safe ? mime : "application/octet-stream";
    const disposition = !safe ? "attachment" : DISPOSITION.test(r.disposition) ? r.disposition : part === "preview" ? "inline" : "attachment";
    return new Response(r.bytes, { status: 200, headers: { "Content-Type": type, "Content-Disposition": disposition, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" } });
  }
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  if (r.state === "refused") return document(d, g.name, "Not available", fileNoticeContent("forbidden"), 403);
  if (r.state === "unavailable") return neutralNotFound();
  return document(d, g.name, "File not available", fileNoticeContent("busy"), 503);
}
