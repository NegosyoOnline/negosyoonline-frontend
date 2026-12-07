/* The affiliate's Shop orders, /dashboard/shop/orders/. Anyone who is not a legacy affiliate gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { shopOrdersPage } from "../../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, shopOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
