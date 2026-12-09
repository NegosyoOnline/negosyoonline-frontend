/* /dashboard/sale-1212/orders/ redirects to My Purchases (ClickUp z8uq9mr0fk; SALE-1212-ORDERS-PAGE-REMOVE). */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { saleOrdersPage } from "../../../../lib/sale-orders-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, saleOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
