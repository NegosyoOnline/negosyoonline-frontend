/* The product's research list, /dashboard/products/<slug>/research/ (ClickUp z8uq9mq1uk). */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { picResearchPage } from "../../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string }> }): Promise<Response> {
  const { article } = await context.params;
  return dashGet(request, (d) => picResearchPage(d, article));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
