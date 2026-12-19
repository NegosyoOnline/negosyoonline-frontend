/* The store owner's old Orders address, /dashboard/store-orders/: it redirects to the Orders item of the Command Center (ORDERS-MENU, z8uq9mwhfr; before that ClickUp z8uq9mpr5g, S0). */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { storeOrdersPage } from "../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
