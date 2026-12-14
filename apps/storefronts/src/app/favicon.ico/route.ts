/* /favicon.ico: browsers ask for it by name. A served Santé site sends them to its icon file (the TWC icon on the TWC hosts); any other host gets the neutral
   404 (ClickUp z8uq9mh8n9). */
import { asset } from "../../lib/assets.ts";
import { isTwcSite } from "../../lib/twc.ts";
import { siteFor } from "../../lib/site.ts";
import { neutralNotFound } from "../../views/neutral.ts";
import { TWC_BRAND } from "../../views/twc/layout.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  /* TWC hosts get the TWC icon: the member host (the stamped site) and the team site (the member site by id). */
  const twc = site.member_site === true || (await isTwcSite(site));
  return new Response(null, { status: 302, headers: { Location: asset(twc ? TWC_BRAND.favicon : "img/sante-favicon-32.png"), "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
