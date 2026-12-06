/* Where Xendit sends the affiliate back, /dashboard/shop/return/?order=<id>: it goes to the order page (the payment state). Anyone who is not a legacy affiliate gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { shopReturnPage } from "../../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, shopReturnPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
