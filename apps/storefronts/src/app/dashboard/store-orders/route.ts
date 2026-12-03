/* The store owner's Orders, /dashboard/store-orders/ (ClickUp z8uq9mpr5g, S0): an empty owner page. Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { storeOrdersPage } from "../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
