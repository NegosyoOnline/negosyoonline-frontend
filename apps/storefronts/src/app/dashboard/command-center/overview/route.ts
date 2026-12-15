/* The store owner's Command Center Overview, /dashboard/command-center/overview/ (ClickUp z8uq9m92fv, step 2e). Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { storeOverviewPage } from "../../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeOverviewPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
