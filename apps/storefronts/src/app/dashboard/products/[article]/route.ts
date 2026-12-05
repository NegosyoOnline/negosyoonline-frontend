/* One Product page, /dashboard/products/<segment>/: a Product Information Center product slug (ClickUp z8uq9mq1uk, the universal product page).
   The old "part_" education articles have no page any more (ClickUp z8uq9mq892): such a segment is looked up as a slug and answers not found. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { picDetailPage } from "../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string }> }): Promise<Response> {
  const { article } = await context.params;
  return dashGet(request, (d) => picDetailPage(d, article));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
