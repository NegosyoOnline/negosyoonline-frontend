/* Where Xendit sends the buyer back after a sale order, /dashboard/sale-1212/return/?order=<id>: the order's page under Your 12.12 orders (behind the usual member gate). */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { saleReturnPage } from "../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, async (d) => saleReturnPage(d));

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
