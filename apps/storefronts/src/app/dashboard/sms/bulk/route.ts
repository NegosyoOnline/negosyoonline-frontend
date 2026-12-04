/* The distributor's Bulk SMS tab, /dashboard/sms/bulk/ (ClickUp z8uq9mn1rd). Redirects to /dashboard/partnership/sms/ (the Partnership frame). */
import { smsMoved } from "../../../../lib/sms-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = () => smsMoved("bulk");

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
