/* The store owner's Store Inbox, /dashboard/partnership/store-inbox/ (ClickUp z8uq9mpu7f, S3): a tab of the Partnership page. Anyone who is not the verified owner gets the neutral 404. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { storeInboxPage } from "../../../../lib/owner-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, storeInboxPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
