/* The required Santé form step, /dashboard/membership-form/ (ClickUp z8uq9mt9yx). GET shows the form, POST saves it. Never cached. */
import { dashGet, dashPost, textOf } from "../../../lib/dashboard-route.ts";
import { membershipFormGet, membershipFormPost } from "../../../lib/membership-form-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, membershipFormGet);
export const POST = (request: Request) => dashPost(request, (d, form) => membershipFormPost(d, textOf(form)));

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
