/* One store policy page (TWCinc site_views.policy_view): GET only, the neutral 404 for a site that is not a served Santé site
   and for a page that is not live. Never indexed. */
import { storefrontEnv } from "./env.ts";
import { htmlResponse } from "./html.ts";
import { fetchPolicy } from "./pack-api.ts";
import { requestHost, siteFor } from "./site.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { policyDocument } from "../views/sante/pack-policies.ts";
import { packContext } from "../views/sante/pack-page.ts";
import { isSignedIn } from "./member.ts";
import { isTwcSite } from "./twc.ts";
import { homeModel } from "../views/sante/model.ts";
import { TWC_CONTENT } from "../views/twc/content.ts";
import { twcPolicyDocument } from "../views/twc/layout.ts";
import { policyContent } from "../views/sante/pack-policies.ts";

export function policyRoute(slug: string): (request: Request) => Promise<Response> {
  return async (request) => {
    /* The site and the policy are both keyed by the host alone: asked together; a policy read for a host that is not served is dropped. */
    const [site, policy] = await Promise.all([siteFor(request), fetchPolicy(slug, requestHost(request), { env: storefrontEnv() })]);
    if (!site) return neutralNotFound();
    if (!policy) return neutralNotFound();
    if (await isTwcSite(site)) {
      /* The TWC team site: the same policy text inside the team's own chrome (ClickUp z8uq9mte7t). */
      const body = policyContent(packContext(site, { price_centavos: 0, currency: "PHP", available: false, agreement: null, payment_accounts: [] }), policy);
      if (!body) return neutralNotFound();
      return htmlResponse(twcPolicyDocument(homeModel(site, undefined, undefined, await isSignedIn(request)), TWC_CONTENT, policy.title, body));
    }
    // The page prints no price: the pack stand-in only completes the page context (its chrome and footer links are the site's).
    const doc = policyDocument(packContext(site, { price_centavos: 0, currency: "PHP", available: false, agreement: null, payment_accounts: [] }), policy);
    return doc ? htmlResponse(doc) : neutralNotFound();
  };
}
