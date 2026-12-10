/* The owner scripts' calls, /dashboard/store/api/<path> (ClickUp z8uq9mpr5g, S0): a same-origin JSON proxy to Django through src/lib/member-owner.ts.
   Only the paths on its allow-list are passed on. A call from another site, or from nowhere, is refused before anything is read. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { ownerApi } from "../../../../../lib/owner-flow.ts";
import { forbidden, postIsSameOrigin } from "../../../../../lib/member.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";
/* The CSV uploads (members/distributors/import, contacts/upload/save) wait up to 55 s for Django (CSV_WRITE_TIMEOUT_MS in src/lib/member-owner.ts);
   60 s is within the Vercel function limit on every plan, so the function outlives that wait. */
export const maxDuration = 60;

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (d instanceof Response) return d;
  if (!d) return neutralNotFound();
  if (request.method !== "GET" && !postIsSameOrigin(request)) return forbidden();
  const { path } = await context.params;
  return ownerApi(d, path);
}

export { run as GET, run as POST, run as PATCH, run as DELETE };
export { neutralNotFound as PUT, neutralNotFound as OPTIONS };
