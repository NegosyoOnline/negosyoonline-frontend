/* The member Product education pages (backend apps/education). Same rules as the Training pages (src/lib/training-flow.ts): a dead
   session clears the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 (a draft, another site's or a
   missing article) is the neutral page; a read that fails shows "try again". */
import { appPromptFor } from "./app-prompt.ts";
import { startGate, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { memberArticle, memberArticles } from "./education-api.ts";
import { mobileAppsFor } from "./env.ts";
import { htmlResponse } from "./html.ts";
import type { PackResult } from "./pack-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { EDU_ID, EDU_TITLE, articleContent, categoryOf, indexContent } from "../views/sante/education.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import type { Markup } from "./html.ts";

const STYLES = ["css/pack-education.css"];
const args = (d: Dash) => ({ host: d.call.host, token: d.call.member_token });

async function gate(d: Dash): Promise<{ name: string } | { response: Response }> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate keeps Products and Academy (AFFILIATE-MENU) // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate0.session;
  if ("response" in s) return s;
  const locked = await gate0.lock;
  return locked ? { response: locked } : { name: s.member.full_name };
}

function document(d: Dash, name: string, title: string, content: Markup): Response {
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title, member: name, current: "products", content, scripts: [], styles: STYLES }));
}

function ended(d: Dash, r: Exclude<PackResult<unknown>, { state: "ok" }>): Response {
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  if (r.state === "unavailable") return neutralNotFound();
  return tryAgain();
}

/** GET /dashboard/products/ (?category=barley|drinks|essentials|beauty). */
export async function productsPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await memberArticles(args(d), d.calls);
  if (r.state !== "ok") return ended(d, r);
  const category = categoryOf(new URL(d.call.request.url).searchParams.get("category"));
  return document(d, g.name, EDU_TITLE, indexContent(r.articles, category, d.appUrl ?? mobileAppsFor(d.call.request)));
}

/** GET /dashboard/products/<id>/. */
export async function articlePage(d: Dash, id: string): Promise<Response> {
  if (!EDU_ID.test(id)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const [one, all] = await Promise.all([memberArticle({ ...args(d), id }, d.calls), memberArticles(args(d), d.calls)]);
  if (one.state !== "ok") return ended(d, one);
  const more = all.state === "ok" ? all.articles.filter((a) => a.id !== id).slice(0, 3) : [];
  return document(d, g.name, one.article.title, articleContent(one.article, more, d.appUrl ?? mobileAppsFor(d.call.request)));
}
