/* The member Product Information Center catalog page (ClickUp z8uq9mq1uj, PIC FE-1): /dashboard/products/ and
   /dashboard/products/category/<slug>/ (state also in ?category=&q=&sort=). Same gates as src/lib/education-flow.ts: a dead session clears the
   cookie and goes to the store home; a member whose dashboard is locked (lockedHome: the pack order is rejected) is redirected to My Purchases before any catalog call; a 404 (unknown category, members off) is the neutral page;
   a read that fails shows the page frame with a "try again" card (503). Order links never appear here: orders go through the official site. */
import { appPromptFor } from "./app-prompt.ts";
import { startGate, signedOut, type Dash } from "./dashboard-flow.ts";
import { picCatalog } from "./pic-api.ts";
import { htmlResponse } from "./html.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { PIC_TITLE, catalogContent, errorContent, parseQuery } from "../views/sante/pic-catalog.ts";

const STYLES = ["css/pack-select.css", "css/pic-base.css", "css/pic-shell.css", "css/pic-catalog.css"];
const SCRIPTS = ["js/pack-select.js", "js/pic-catalog.js"];

const readCatalog = (d: Dash, query: NonNullable<ReturnType<typeof parseQuery>>) =>
  picCatalog({ host: d.call.host, token: d.call.member_token, category: query.category === "all" ? undefined : query.category, q: query.q, sort: query.sort === "featured" ? undefined : query.sort, tab: query.tab }, d.calls);

/** GET /dashboard/products/ (?category=&q=&sort=) and, with `pathCategory`, /dashboard/products/category/<slug>/. */
export async function picCatalogPage(d: Dash, pathCategory = ""): Promise<Response> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate keeps Products (AFFILIATE-MENU) // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const url = new URL(d.call.request.url);
  const query = parseQuery(url.searchParams, pathCategory);
  /* The catalog read needs only the member's token, so it starts beside the gate (only with a member cookie: with none the gate redirects and nothing is asked).
     If the gate ends the request, the answer is dropped (never an unhandled rejection). */
  const read = query && d.call.member_token ? readCatalog(d, query) : null;
  read?.catch(() => undefined);
  const s = await gate0.session;
  if ("response" in s) return s.response;
  const locked = await gate0.lock;
  if (locked) return locked;
  if (!query) return neutralNotFound();
  const document = (content: ReturnType<typeof errorContent>, status = 200): Response =>
    htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title: PIC_TITLE, member: s.member.full_name, current: "products", content, scripts: SCRIPTS, styles: STYLES }), status);
  const r = await (read ?? readCatalog(d, query));
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state !== "ok") return document(errorContent(query), 503);
  return document(catalogContent(r.catalog, query));
}
