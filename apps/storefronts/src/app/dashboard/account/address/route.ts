/* The Account Settings address edit post, /dashboard/account/address/ (ClickUp z8uq9mpgyw). */
import { accountAddressPost } from "../../../../lib/account-flow.ts";
import { dashPost, textOf } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d, form) => accountAddressPost(d, textOf(form)));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
