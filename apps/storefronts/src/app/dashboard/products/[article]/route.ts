/* One Product education article, /dashboard/products/<id>/. */
import { dashGet } from "../../../../lib/dashboard-route.ts";
import { articlePage } from "../../../../lib/education-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ article: string }> }): Promise<Response> {
  const { article } = await context.params;
  return dashGet(request, (d) => articlePage(d, article));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
