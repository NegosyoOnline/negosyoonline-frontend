/* The site and its pack for a request, asked together. Both reads are keyed by the host alone, so the pack read does not wait for the
   site read; when the host is not a served Santé site the pack answer is simply dropped (a read: nothing is changed by asking). Neither
   function throws (fetchSite and fetchPack answer null on any failure), so the dropped answer can never become an unhandled rejection. */
import type { Pack, Site } from "./django.ts";
import { fetchPack } from "./django.ts";
import { storefrontEnv } from "./env.ts";
import { requestHost, siteFor } from "./site.ts";

/** The served site and its pack, or null when the host is not served or the pack is off (the callers answer the neutral 404). */
export async function siteAndPack(request: Request): Promise<{ site: Site; pack: Pack } | null> {
  const [site, pack] = await Promise.all([siteFor(request), fetchPack(requestHost(request), storefrontEnv())]);
  return site && pack ? { site, pack } : null;
}
