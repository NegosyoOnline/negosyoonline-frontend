/* "Your 12.12 orders" pages and the Xendit return, for each campaign (/dashboard/sale-1212/ and /dashboard/sale-xmas/) (ClickUp z8uq9mr0fk): the member's own sale orders from the backend's sale-1212/orders/ and orders/<id>/, behind the same member gate as
   the other dashboard pages (a dead session clears the cookie and goes to the store home; an affiliate has no sale). A site the sale is not enabled for (404) gets the neutral 404. */
import { redirect } from "./member.ts";
import { session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { htmlResponse } from "./html.ts";
import { CAMPAIGN_1212, saleCall, type SaleCampaign } from "./sale-1212.ts";
import { parseOrder } from "./shop-types.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { PURCHASES_PATH } from "../views/sante/member.ts";
import { SALE_ORDERS_STYLES, saleOrderContent, viewOf } from "../views/sante/sale-1212.ts";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

async function read(d: Dash, path: string, campaign: SaleCampaign): Promise<{ body: unknown } | { response: Response }> {
  const a = await saleCall({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan: { path, payload: {}, multipart: false }, campaign }, d.calls);
  if (a.state !== "ok") return { response: tryAgain() };
  if (a.status === 401) return { response: signedOut(d) };
  if (a.status === 404 || a.status === 403) return { response: neutralNotFound() };
  if (a.status !== 200) return { response: tryAgain() };
  return { body: a.body };
}

const doc = (d: Dash, member: string, title: string, content: ReturnType<typeof saleOrderContent>) =>
  htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title, member, current: "home", content, scripts: [], styles: SALE_ORDERS_STYLES }));

/** GET /dashboard/sale-1212/orders/: the separate list is gone (Coach Ed, SALE-1212-ORDERS-PAGE-REMOVE, 2026-12-09); My Purchases lists these orders now. Old links go there, behind the usual member gate. */
export async function saleOrdersPage(d: Dash): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  return redirect(PURCHASES_PATH);
}

/** GET /dashboard/sale-1212/orders/<id>/ */
export async function saleOrderPage(d: Dash, id: string, campaign: SaleCampaign = CAMPAIGN_1212): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  if (!ID.test(id)) return neutralNotFound();
  const r = await read(d, `orders/${id}`, campaign);
  if ("response" in r) return r.response;
  const order = parseOrder(r.body);
  if (!order) return tryAgain();
  return doc(d, s.member.full_name, `Order ${order.order_number}`, saleOrderContent(order, viewOf(campaign)));
}

/** GET /dashboard/sale-1212/return/?order=<id>: where Xendit sends the buyer back: the order's page. */
export function saleReturnPage(d: Dash, campaign: SaleCampaign = CAMPAIGN_1212): Response {
  const id = new URL(d.call.request.url).searchParams.get("order") ?? "";
  return redirect(ID.test(id) ? `${campaign.ordersPath}${id}/` : PURCHASES_PATH);
}
