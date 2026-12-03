/* The Santé Business Upgrade Sale page (ClickUp z8uq9mnkt3). Same answers as the Membership Pack landing page: a site that is not a
   served Santé site, or whose pack is switched off, gets the neutral 404. Never cached, never indexed. The Meta Pixel and the visit
   follow the landing page's rules (consent unchanged). When the sale has ended the page says so and links to the Membership Pack. */
import { fetchPack } from "../../../lib/django.ts";
import { storefrontEnv } from "../../../lib/env.ts";
import { htmlResponse } from "../../../lib/html.ts";
import { afterResponse, metaPage } from "../../../lib/meta.ts";
import { servedHost } from "../../../lib/seo.ts";
import { requestHost, siteFor } from "../../../lib/site.ts";
import { neutralNotFound } from "../../../views/neutral.ts";
import { packContext } from "../../../views/sante/pack-page.ts";
import { upgradeSaleDocument } from "../../../views/sante/upgrade-sale.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const pack = await fetchPack(requestHost(request), storefrontEnv());
  if (!pack) return neutralNotFound();
  const meta = metaPage({
    request, site, host: requestHost(request), env: storefrontEnv(), events: ["PageView", "ViewContent"], pack,
  });
  if (meta.send) await afterResponse(meta.send);
  return meta.finish(htmlResponse(upgradeSaleDocument({ ...packContext(site, pack), tracking: meta.markup }, pack, new Date(), new URL(request.url).search, servedHost(request))));
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
