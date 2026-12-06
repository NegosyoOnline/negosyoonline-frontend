/* The former landing page address, /funnel/membership-pack/landing-page/, kept as a safety net (ClickUp z8uq9m92fv,
   REFERRAL-LINKS-COMPACT): the page now lives at /funnel/membership-pack/. 302 with the query string kept (so a
   ?ref= referral link still works), 307 for a method that is not GET or HEAD so a POST keeps its method. A site that
   is not a served Santé site gets the neutral 404. Never cached, never indexed. */
import { siteFor } from "../../../../lib/site.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

async function toLanding(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const status = request.method === "GET" || request.method === "HEAD" ? 302 : 307;
  return new Response(null, {
    status,
    headers: { Location: `/funnel/membership-pack/${new URL(request.url).search}`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

export { toLanding as GET, toLanding as POST, toLanding as PUT, toLanding as PATCH, toLanding as DELETE, toLanding as HEAD };
export { neutralNotFound as OPTIONS };
