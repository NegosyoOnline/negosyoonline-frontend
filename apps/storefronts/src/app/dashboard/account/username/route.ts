/* The Account Settings username save, /dashboard/account/username/ (REFLINK-IS-USERNAME; only while the username is blank). Same-origin form post. */
import { usernamePost } from "../../../../lib/account-flow.ts";
import { dashPost, textOf } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d, form) => usernamePost(d, textOf(form)));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
