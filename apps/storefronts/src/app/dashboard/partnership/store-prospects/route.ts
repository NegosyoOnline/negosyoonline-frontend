/* The store owner's Prospect List, /dashboard/partnership/store-prospects/ (ClickUp z8uq9mpu7g, S5). Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { storeProspectsPage } from "../../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeProspectsPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
