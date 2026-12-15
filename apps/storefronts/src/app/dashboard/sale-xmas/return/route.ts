/* Where Xendit sends the buyer back after a Christmas Wellness Gift Sale order, /dashboard/sale-xmas/return/?order=<id> (ClickUp z8uq9mu87d): the order's page (behind the usual member gate). */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { saleReturnPage } from "../../../../lib/sale-orders-flow.ts";
import { CAMPAIGN_XMAS } from "../../../../lib/sale-1212.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, async (d) => saleReturnPage(d, CAMPAIGN_XMAS));

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
