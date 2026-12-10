/* The store owner's Email Marketing, /dashboard/partnership/store-email/ (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU): a tab of the Partnership page. Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { storeEmailPage } from "../../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeEmailPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
