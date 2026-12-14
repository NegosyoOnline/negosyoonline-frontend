/* From a request to the site it is for: clean the host, apply a local alias, ask Django. */
import { fetchSite, fetchSiteLookup, type Site, type SiteLookup } from "./django.ts";
import { memberHost, memberSiteHost, storefrontEnv } from "./env.ts";
import { cleanHost, lookupHost, parseAliases } from "./host.ts";
import { onInstallHost } from "./pwa.ts";

/** The host to ask Django about for this request, or "" when there is nothing to look up. */
export function requestHost(request: Request): string {
  const aliases = parseAliases(storefrontEnv().hostAliases);
  /* STOREFRONT_MEMBER_SITE_HOST: the member host (dash.twcako.com) is not a host the API resolves, so a request on it is looked up as the member
     site's own host. The local aliases still apply to the host that comes out of this. Either setting unset: the old behaviour. */
  const member = memberHost();
  const siteHost = memberSiteHost();
  const here = cleanHost(request.headers.get("host")).replace(/:\d+$/, "");
  if (member && siteHost && here === member) return lookupHost(siteHost, aliases);
  return lookupHost(request.headers.get("host"), aliases);
}

/** A copy of the site marked installable and as the member site (src/lib/pwa.ts) when this request is for the member host; the cached site itself is never changed. */
function stamped<T extends Site>(site: T, request: Request): T {
  return onInstallHost(request) ? { ...site, pwa: true, member_site: true } : site;
}

export async function siteFor(request: Request): Promise<Site | null> {
  const site = await fetchSite(requestHost(request), storefrontEnv());
  return site ? stamped(site, request) : null;
}

/** Like siteFor, but tells "the API is unavailable" apart from "not a served site" (null). Only the dashboard routes use it. */
export async function siteLookup(request: Request): Promise<SiteLookup> {
  const found = await fetchSiteLookup(requestHost(request), storefrontEnv());
  return found && "site" in found ? { site: stamped(found.site, request) } : found;
}
