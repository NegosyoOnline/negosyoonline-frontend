/* One Product Information Center category, /dashboard/products/category/<slug>/ (ClickUp z8uq9mq1uj). */
import { dashGet } from "../../../../../lib/dashboard-route.ts";
import { picCatalogPage } from "../../../../../lib/pic-flow.ts";
import { neutralNotFound } from "../../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await context.params;
  return dashGet(request, (d) => picCatalogPage(d, slug));
}

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
