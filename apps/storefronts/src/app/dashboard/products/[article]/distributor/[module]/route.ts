/* One Distributor's Corner module, /dashboard/products/<slug>/distributor/<module>/ (ClickUp z8uq9mq1uk). The backend decides who may open it. */
import { dashGet } from "../../../../../../lib/dashboard-route.ts";
import { picModulePage } from "../../../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string; module: string }> }): Promise<Response> {
  const { article, module } = await context.params;
  return dashGet(request, (d) => picModulePage(d, article, module));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
