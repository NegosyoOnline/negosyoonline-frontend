/* The Year-End Mega Clearance Sale page script's calls, /dashboard/sale-year-end/api/<path> (ClickUp z8uq9mykg1): a same-origin proxy to Django's /storefront/v1/sale-year-end/, the same allow-list as the 12.12 proxy
   (src/lib/sale-1212.ts planOf). A post from another site, or from nowhere, is refused before anything is read. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { forbidden, postIsSameOrigin } from "../../../../../lib/member.ts";
import { CAMPAIGN_YEAR_END, saleApi } from "../../../../../lib/sale-1212.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (d instanceof Response) return d;
  if (!d) return neutralNotFound();
  if (!postIsSameOrigin(request)) return forbidden();
  const { path } = await context.params;
  return saleApi(d, path, CAMPAIGN_YEAR_END);
}

export { run as POST };
export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
