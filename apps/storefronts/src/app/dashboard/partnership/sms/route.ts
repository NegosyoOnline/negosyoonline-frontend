/* A distributor's SMS Marketing, /dashboard/partnership/sms/ (ClickUp z8uq9mn1rd; PARTNER-UI-UPDATE-1-FIX-1): a page of the Partnership frame. A member without capabilities.sms_marketing goes to Home. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { smsPage } from "../../../../lib/sms-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, smsPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
