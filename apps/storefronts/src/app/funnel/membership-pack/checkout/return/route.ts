/* Where Xendit sends the buyer back (src/lib/pack-pay-flow.ts). GET shows the payment; POST (Try again) asks for a new invoice, or whether a new checkout is safe. */
import { obGet, obPost } from "../../../../../lib/onboarding-route.ts";
import { returnGet, returnPost, returnPostAllowed } from "../../../../../lib/pack-pay-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => obGet(request, (f) => returnGet(f));
export const POST = (request: Request) => obPost(request, (f, text) => returnPost(f, text), returnPostAllowed);

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
