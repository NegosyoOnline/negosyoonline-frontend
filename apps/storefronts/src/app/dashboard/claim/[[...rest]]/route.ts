/* CLAIM-LINK-REDIRECT (Coach Ed, ClickUp z8uq9mrr6p): the old claim page is gone, but its link, /dashboard/claim/, was broadcast, so it never 404s: any
   path under it, with or without a query string, and any method that reaches it, is a 303 to the sign-in page, where the claim now starts.
   A site that is not served is the neutral 404. */
import { redirect } from "../../../../lib/member.ts";
import { memberRedirect } from "../../../../lib/member-host.ts";
import { siteFor } from "../../../../lib/site.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";
import { SIGN_IN_PATH } from "../../../../views/sante/member.ts";

export const dynamic = "force-dynamic";

async function toSignIn(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const moved = await memberRedirect(request, site);
  if (moved) return moved;
  return redirect(SIGN_IN_PATH);
}

export { toSignIn as GET, toSignIn as POST, toSignIn as PUT, toSignIn as PATCH, toSignIn as DELETE, toSignIn as OPTIONS };
