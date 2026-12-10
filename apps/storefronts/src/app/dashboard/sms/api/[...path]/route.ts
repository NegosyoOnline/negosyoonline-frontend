/* The page scripts' calls for SMS Marketing and Contacts, /dashboard/sms/api/<path> (ClickUp z8uq9mn1rd): a same-origin JSON proxy to Django
   through src/lib/member-sms.ts. Only the paths on its allow-list are passed on. A call from another site, or from nowhere, is refused
   before anything is read. */
import { dashFor } from "../../../../../lib/dashboard-route.ts";
import { smsApi } from "../../../../../lib/sms-flow.ts";
import { forbidden, postIsSameOrigin } from "../../../../../lib/member.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

async function run(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const d = await dashFor(request);
  if (d instanceof Response) return d;
  if (!d) return neutralNotFound();
  if (request.method !== "GET" && !postIsSameOrigin(request)) return forbidden();
  const { path } = await context.params;
  return smsApi(d, path);
}

export { run as GET, run as POST, run as PATCH, run as DELETE };
export { neutralNotFound as PUT, neutralNotFound as OPTIONS };
