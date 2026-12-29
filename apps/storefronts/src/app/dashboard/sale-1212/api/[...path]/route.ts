/* The sale page script's calls, /dashboard/sale-1212/api/<path>: a same-origin proxy to Django's /storefront/v1/sale-1212/ (src/lib/sale-1212.ts planOf is the allow-list: state, quote,
   orders, orders/<id>, orders/place, orders/<id>/pay; POST only, so My Purchases reads an unpaid order by POST too). A post from another site, or from nowhere, is refused before anything is read. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { forbidden, postIsSameOrigin } from "../../../../../lib/member.ts";
import { saleApi } from "../../../../../lib/sale-1212.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (d instanceof Response) return d;
  if (!d) return neutralNotFound();
  if (!postIsSameOrigin(request)) return forbidden();
  const { path } = await context.params;
  return saleApi(d, path);
}

export { run as POST };
export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
