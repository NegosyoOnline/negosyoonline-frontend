/* The old order page, /dashboard/shop/orders/<id>/: it redirects to the order's card in My Purchases (MYPURCHASES-ORDER-CARDS). Anyone who is not a legacy affiliate gets the neutral 404. */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { shopOrderPage } from "../../../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  return dashGet(request, (d) => shopOrderPage(d, id));
};

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
