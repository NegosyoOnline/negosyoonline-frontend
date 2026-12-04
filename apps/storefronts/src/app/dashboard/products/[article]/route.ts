/* One Product page, /dashboard/products/<segment>/. A segment that starts "part_" is a store owner's education article (the existing page,
   unchanged); any other segment is a Product Information Center product slug (ClickUp z8uq9mq1uk, the universal product page). */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { articlePage } from "../../../../lib/education-flow.ts";
import { picDetailPage } from "../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string }> }): Promise<Response> {
  const { article } = await context.params;
  return dashGet(request, (d) => (article.startsWith("part_") ? articlePage(d, article) : picDetailPage(d, article)));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
