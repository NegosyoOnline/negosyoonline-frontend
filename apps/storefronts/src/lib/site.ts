/* From a request to the site it is for: clean the host, apply a local alias, ask Django. */
import { fetchSite, fetchSiteLookup, type Site, type SiteLookup } from "./django.ts";
import { storefrontEnv } from "./env.ts";
import { lookupHost, parseAliases } from "./host.ts";
import { onInstallHost } from "./pwa.ts";

/** The host to ask Django about for this request, or "" when there is nothing to look up. */
export function requestHost(request: Request): string {
  return lookupHost(request.headers.get("host"), parseAliases(storefrontEnv().hostAliases));
}

/** A copy of the site marked installable (src/lib/pwa.ts) when this request is for the member host; the cached site itself is never changed. */
function stamped<T extends Site>(site: T, request: Request): T {
  return onInstallHost(request) ? { ...site, pwa: true } : site;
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
