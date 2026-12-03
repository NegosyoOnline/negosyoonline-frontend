/* The Contact & Security steps of Account Settings, POST /dashboard/account/contact/ (ClickUp z8uq9mpqx9): the page's script posts
   kind, step and the value or code; the answer is JSON. */
import { contactPost } from "../../../../lib/account-flow.ts";
import { dashPost, textOf } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d, form) => contactPost(d, textOf(form)));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
