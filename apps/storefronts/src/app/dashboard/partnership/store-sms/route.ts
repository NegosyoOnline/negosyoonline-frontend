/* The store owner's Store SMS, /dashboard/partnership/store-sms/ (ClickUp z8uq9mpued, S4): a tab of the Partnership page. Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { storeSmsPage } from "../../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeSmsPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
