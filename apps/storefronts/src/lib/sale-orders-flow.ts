/* "Your 12.12 orders" pages and the Xendit return, for each campaign (/dashboard/sale-1212/ and /dashboard/sale-xmas/) (ClickUp z8uq9mr0fk): the member's own sale orders from the backend's sale-1212/orders/ and orders/<id>/, behind the same member gate as
   the other dashboard pages (a dead session clears the cookie and goes to the store home; an affiliate has no sale). A site the sale is not enabled for (404) gets the neutral 404. */
import { redirect } from "./member.ts";
import { session, type Dash } from "./dashboard-flow.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { PURCHASES_PATH } from "../views/sante/member.ts";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** GET /dashboard/sale-1212/orders/: the separate list is gone (Coach Ed, SALE-1212-ORDERS-PAGE-REMOVE, 2026-12-09); My Purchases lists these orders now. Old links go there, behind the usual member gate. */
export async function saleOrdersPage(d: Dash): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  return redirect(PURCHASES_PATH);
}

/** GET /dashboard/sale-1212/orders/<id>/ (and sale-xmas): the separate order page is gone (MYPURCHASES-ORDER-CARDS, Coach Ed, 2026-12-20); the order's details are the View Details of its card in My Purchases. The old address redirects to that card, behind the usual member gate. */
export async function saleOrderPage(d: Dash, id: string): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  if (!ID.test(id)) return neutralNotFound();
  return redirect(`${PURCHASES_PATH}#order-${id}`, 308);
}

/** GET /dashboard/sale-1212/return/?order=<id> (and sale-xmas): where Xendit sends the buyer back: My Purchases at that order's card. It does nothing else (no event, no upload, no token): the order's state is read there. */
export function saleReturnPage(d: Dash): Response {
  const id = new URL(d.call.request.url).searchParams.get("order") ?? "";
  return redirect(ID.test(id) ? `${PURCHASES_PATH}#order-${id}` : PURCHASES_PATH);
}
