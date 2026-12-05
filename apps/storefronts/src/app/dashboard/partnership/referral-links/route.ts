/* Referral Links, /dashboard/partnership/referral-links/ (ClickUp z8uq9mq94d): a page of the Partnership frame. Every signed-in member opens it (Member, Distributor, store owner). */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { referralLinksPage } from "../../../../lib/referral-links-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, referralLinksPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
