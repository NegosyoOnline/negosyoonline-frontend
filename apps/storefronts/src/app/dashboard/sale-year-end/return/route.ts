/* Where Xendit sends the buyer back after a Year-End Mega Clearance Sale order, /dashboard/sale-year-end/return/?order=<id> (ClickUp z8uq9mykg1): My Purchases at that order's card (MYPURCHASES-ORDER-CARDS), behind the usual member gate. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { saleReturnPage } from "../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, async (d) => saleReturnPage(d));

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
