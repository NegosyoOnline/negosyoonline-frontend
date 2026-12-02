/* The member Partnership page, /dashboard/partnership/ (Partner HQ). Signed out it goes to the store home; a rejected order sends it to My Purchases. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { partnershipPage } from "../../../lib/partnership-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, partnershipPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
