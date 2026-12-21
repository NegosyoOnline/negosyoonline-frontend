/* "I already have the app" of the install popup, /dashboard/sante-app/confirm/ (ClickUp z8uq9mwyub). Same-origin post, JSON answer. */
import { santeAppConfirmPost } from "../../../../lib/app-prompt.ts";
import { dashPost } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d) => santeAppConfirmPost(d));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
