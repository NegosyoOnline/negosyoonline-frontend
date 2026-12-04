/* A restricted PIC file, /dashboard/pic-files/<id>/<download|preview>/ (ClickUp z8uq9mq1uk, contract D2): fetched here with the member session and sent on. */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { picFilePage } from "../../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string; part: string }> }): Promise<Response> {
  const { id, part } = await context.params;
  return dashGet(request, (d) => picFilePage(d, id, part));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
