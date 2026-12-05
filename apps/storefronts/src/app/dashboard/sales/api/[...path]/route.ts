/* The Orders page script's reads, /dashboard/sales/api/<path> (ORDERS-PAGE-REWORK R-F5): a same-origin JSON proxy to Django through src/lib/member-sales.ts. GET only;
   only the two paths on its allow-list are passed on. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { salesApi } from "../../../../../lib/sales-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (!d) return neutralNotFound();
  const { path } = await context.params;
  return salesApi(d, path);
}

export { run as GET };
export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
