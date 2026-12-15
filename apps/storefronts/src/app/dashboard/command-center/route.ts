/* The store owner's Command Center, /dashboard/command-center/ (ClickUp z8uq9m92fv, step 2a). Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { commandCenterPage } from "../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, commandCenterPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
