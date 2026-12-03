/* The Terms of Use and Privacy Policy acceptance post, /dashboard/account/legal/ (ClickUp z8uq9mpgyw). */
import { legalPost } from "../../../../lib/account-flow.ts";
import { dashPost, textOf } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d, form) => legalPost(d, textOf(form)));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
