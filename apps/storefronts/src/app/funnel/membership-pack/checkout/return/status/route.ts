/* The return page's poll: the payment's state as JSON, never cached (src/lib/pack-pay-flow.ts). GET asks with the checkout
   cookie; POST carries the order reference in its body (never in the address) and must come from this host. */
import { obFlowFor, obPost } from "../../../../../../lib/onboarding-route.ts";
import { returnStatus } from "../../../../../../lib/pack-pay-flow.ts";
import { neutralNotFound } from "../../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const f = await obFlowFor(request);
  if (!f) return neutralNotFound();
  return returnStatus(f);
}

export const POST = (request: Request) => obPost(request, (f, text) => returnStatus(f, text.o ?? ""));

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
