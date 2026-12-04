/* A health topic in the product's context, /dashboard/products/<slug>/wellness/<topic>/ (ClickUp z8uq9mq1uk). */
import { dashGet } from "../../../../../../lib/dashboard-route.ts";
import { picTopicPage } from "../../../../../../lib/pic-detail-flow.ts";
import { neutralNotFound } from "../../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string; topic: string }> }): Promise<Response> {
  const { article, topic } = await context.params;
  return dashGet(request, (d) => picTopicPage(d, article, topic));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
