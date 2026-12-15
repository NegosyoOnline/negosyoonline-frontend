/* One Christmas Wellness Gift Sale order, /dashboard/sale-xmas/orders/<id>/ (ClickUp z8uq9mu87d). */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { saleOrderPage } from "../../../../../lib/sale-orders-flow.ts";
import { CAMPAIGN_XMAS } from "../../../../../lib/sale-1212.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  return dashGet(request, (d) => saleOrderPage(d, id, CAMPAIGN_XMAS));
};

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
