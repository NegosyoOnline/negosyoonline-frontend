/* The Santé referral code save, /dashboard/account/sante-ref/ (SANTE-REF-PER-MEMBER). Same-origin post, JSON answer. */
import { santeRefPost } from "../../../../lib/account-flow.ts";
import { dashPost, textOf } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d, form) => santeRefPost(d, textOf(form)));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
