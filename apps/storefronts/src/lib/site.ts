/* From a request to the site it is for: clean the host, apply a local alias, ask Django. */
import { fetchSite, fetchSiteLookup, type Site, type SiteLookup } from "./django.ts";
import { memberHost, memberSiteHost, storefrontEnv } from "./env.ts";
import { cleanHost, lookupHost, parseAliases } from "./host.ts";
import { isMemberSite } from "./member-host.ts";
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

/** A copy of the site with its member-site marks (never changing the cached site itself). `pwa` (installable, src/lib/pwa.ts) is for a request on the member
    host only. `member_site` (the TWC look of the member chrome, src/views/sante/member.ts) follows the SITE, not the host of the request: it is set on the member
    host and on every other host of the member site (found by its id, src/lib/member-host.ts), so the member pages never fall back to the Santé look. Every other
    site is left as it is. */
async function stamped<T extends Site>(site: T, request: Request): Promise<T> {
  if (onInstallHost(request)) return { ...site, pwa: true, member_site: true };
  return (await isMemberSite(site)) ? { ...site, member_site: true } : site;
}

export async function siteFor(request: Request): Promise<Site | null> {
  const site = await fetchSite(requestHost(request), storefrontEnv());
  return site ? await stamped(site, request) : null;
}

/** Like siteFor, but tells "the API is unavailable" apart from "not a served site" (null). Only the dashboard routes use it. */
export async function siteLookup(request: Request): Promise<SiteLookup> {
  const found = await fetchSiteLookup(requestHost(request), storefrontEnv());
  return found && "site" in found ? { site: await stamped(found.site, request) } : found;
}
