/* The required "Confirm your email" step, /dashboard/confirm-email/ (ClickUp z8uq9mt8kh). GET only: its posts are /dashboard/email/send/ and /verify/. Never cached. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { confirmEmailGet } from "../../../lib/email-confirm-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, confirmEmailGet);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
