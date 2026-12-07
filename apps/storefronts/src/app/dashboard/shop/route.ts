/* The Affiliate Shop, /dashboard/shop/: the one-page order builder for a legacy affiliate. Anyone else gets the neutral 404; signed out goes to the store home. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { shopPage } from "../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, shopPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
