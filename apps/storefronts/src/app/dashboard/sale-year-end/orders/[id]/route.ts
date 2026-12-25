/* The Year-End sale order page address, /dashboard/sale-year-end/orders/<id>/: it redirects to the order's card in My Purchases (MYPURCHASES-ORDER-CARDS). */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { saleOrderPage } from "../../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  return dashGet(request, (d) => saleOrderPage(d, id));
};

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
