/* The old Orders address, /dashboard/sales/: it redirects to the "Orders from your link" section of My Purchases (ORDERS-MENU, z8uq9mwhfr; before that ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw). */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { salesPage } from "../../../lib/sales-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, salesPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
