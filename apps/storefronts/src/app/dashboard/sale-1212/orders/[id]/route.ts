/* One 12.12 order, /dashboard/sale-1212/orders/<id>/ (ClickUp z8uq9mr0fk). */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { saleOrderPage } from "../../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  return dashGet(request, (d) => saleOrderPage(d, id));
};

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
