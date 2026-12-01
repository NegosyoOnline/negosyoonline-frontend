/* The distributor's Schedule SMS tab, /dashboard/sms/schedule/ (ClickUp z8uq9mn1rd). A member without capabilities.sms_marketing goes to Home. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { smsPage } from "../../../../lib/sms-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, (d) => smsPage(d, "schedule"));

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
