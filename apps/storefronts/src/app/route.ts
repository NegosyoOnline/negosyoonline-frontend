/* The site root. A served Santé site gets its home; anything else gets the neutral 404.
   "?contact=sent" is where /contact/ sends a visitor whose message went out: the home then
   shows the form's thank-you line, as the approved site does. */
import { storefrontEnv } from "../lib/env.ts";
import { htmlResponse } from "../lib/html.ts";
import { isSignedIn } from "../lib/member.ts";
import { afterResponse, metaPage } from "../lib/meta.ts";
import { homePayMethods } from "../lib/home-pay.ts";
import { homeDrawer } from "../lib/shop-flow.ts";
import { servedHost } from "../lib/seo.ts";
import { requestHost, siteFor } from "../lib/site.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { homeDocument, homeSeo } from "../views/sante/home.ts";
import { emptyContactForm, homeModel, sentContactForm } from "../views/sante/model.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  /* The pack read (the payment methods) is keyed by the host alone and changes nothing: it starts with the site read, and is dropped for
     a host that is not served. The member and basket reads wait for the site: they carry the visitor's cookies. */
  const methods = homePayMethods(requestHost(request));
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const sent = new URL(request.url).searchParams.get("contact") === "sent";
  const [signedIn, pay_methods, drawer] = await Promise.all([isSignedIn(request), methods, homeDrawer(request, site)]);
  const model = { ...homeModel(site, sent ? sentContactForm() : emptyContactForm(), undefined, signedIn), pay_methods };
  /* The Meta Pixel: the notice, or after Accept the data block, with the server events sent after the response. */
  const meta = metaPage({ request, site, host: requestHost(request), env: storefrontEnv(), events: ["PageView"] });
  if (meta.send) await afterResponse(meta.send);
  /* A plain visit is indexable (ClickUp z8uq9mh8n9, ruling 1100430000599937): its canonical drops the query string. The thank-you
     view after a sent message ("?contact=sent") stays noindex, as does a request whose Host is not a plain host name. */
  const host = servedHost(request);
  const index = !sent && host !== "";
  const seo = index ? homeSeo(site.display_name, host) : undefined;
  return meta.finish(htmlResponse(homeDocument({ ...model, seo, drawer, tracking: meta.markup }), 200, { index })); // the basket's badge and rows are the visitor's own
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
