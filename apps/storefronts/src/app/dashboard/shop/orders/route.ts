/* The affiliate's old Shop orders list, /dashboard/shop/orders/: it redirects to My Purchases (ORDERS-MENU, z8uq9mwhfr). The order pages under it, /dashboard/shop/orders/<id>/, stay. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { shopOrdersPage } from "../../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, shopOrdersPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
