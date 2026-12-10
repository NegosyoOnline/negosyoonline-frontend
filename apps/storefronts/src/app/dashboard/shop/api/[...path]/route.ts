/* The Shop page script's calls, /dashboard/shop/api/<path>: a same-origin proxy to Django through src/lib/member-shop.ts. Only the paths on its allow-list are passed on
   (products, orders, orders/<id>, quote, and the order post with the proof file). A post from another site, or from nowhere, is refused before anything is read. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { forbidden, postIsSameOrigin } from "../../../../../lib/member.ts";
import { shopApi } from "../../../../../lib/shop-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (d instanceof Response) return d;
  if (!d) return neutralNotFound();
  if (request.method !== "GET" && !postIsSameOrigin(request)) return forbidden();
  const { path } = await context.params;
  return shopApi(d, path);
}

export { run as GET, run as POST };
export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
