/* /dashboard/sale-january/orders/ redirects to My Purchases (parent task z8uq9mywgt), as the 12.12 list does. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { saleOrdersPage } from "../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, saleOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
