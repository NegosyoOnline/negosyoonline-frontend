/* The "Your final Santé username" page and its post, /dashboard/username/ (ClickUp z8uq9mq7x3, USERNAME-FINAL-AT-ONBOARDING). Never cached. */
import { dashGet, dashPost, textOf } from "../../../lib/dashboard-route.ts";
import { usernameGet, usernamePost } from "../../../lib/username-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, usernameGet);
export const POST = (request: Request) => dashPost(request, (d, form) => usernamePost(d, textOf(form)));

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
