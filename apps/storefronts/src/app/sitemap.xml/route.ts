/* /sitemap.xml: the two indexable pages of the served host. Only a served Santé site answers; any other host gets the
   neutral 404 (ClickUp z8uq9mh8n9). */
import { servedHost, sitemapXml } from "../../lib/seo.ts";
import { siteFor } from "../../lib/site.ts";
import { isTwcSite } from "../../lib/twc.ts";
import { PAGE_PATH } from "../../views/twc/content.ts";
import { neutralNotFound } from "../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const site = await siteFor(request);
  const host = servedHost(request);
  if (!site || !host) return neutralNotFound();
  /* The TWC team site lists its public pages too: About, Why TWC and Help. */
  const extra = (await isTwcSite(site)) ? [PAGE_PATH.about, PAGE_PATH.why, PAGE_PATH.help] : [];
  return new Response(sitemapXml(host, extra), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } });
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
