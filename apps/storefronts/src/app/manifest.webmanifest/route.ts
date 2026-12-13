/* /manifest.webmanifest: the web app manifest of the installable Santé app (ClickUp z8uq9mte70, A1). Host-aware: only the member host
   (STOREFRONT_MEMBER_HOST) of a served site gets it; every other host, a second store, a custom domain or an unknown host, gets the neutral 404.
   Cache-Control is private, so no shared cache can hand one host's manifest to another. */
import { manifestFor, onInstallHost } from "../../lib/pwa.ts";
import { siteFor } from "../../lib/site.ts";
import { neutralNotFound } from "../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (!onInstallHost(request)) return neutralNotFound();
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  return new Response(JSON.stringify(manifestFor(site)), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "private, no-cache",
      Vary: "Host",
      "X-Robots-Tag": "noindex",
    },
  });
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
