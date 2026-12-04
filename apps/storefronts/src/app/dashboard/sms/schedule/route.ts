/* The distributor's Schedule SMS tab, /dashboard/sms/schedule/ (ClickUp z8uq9mn1rd). Redirects to /dashboard/partnership/sms/ (the Partnership frame). */
import { smsMoved } from "../../../../lib/sms-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = () => smsMoved("schedule");

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
