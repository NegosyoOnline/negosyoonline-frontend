/* The member Product Information Center, /dashboard/products/ (ClickUp z8uq9mq1uj). Signed out it goes to the store home; a rejected order sends it to My Purchases. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { picCatalogPage } from "../../../lib/pic-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, (d) => picCatalogPage(d));

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
