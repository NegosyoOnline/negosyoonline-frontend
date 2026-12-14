/* /dashboard/sw.js: the dashboard's service worker (ClickUp z8uq9mte70, A2). It lives under /dashboard/ so its scope is /dashboard/ with no extra header. Only the
   member host of a served site gets it; anywhere else the neutral 404. `no-cache` makes the browser re-check it on every update check, which is how the kill-switch
   version (src/lib/pwa.ts WORKER_MODE) reaches installed copies. */
import { activeWorkerScript, onInstallHost } from "../../../lib/pwa.ts";
import { siteFor } from "../../../lib/site.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (!onInstallHost(request)) return neutralNotFound();
  if (!(await siteFor(request))) return neutralNotFound();
  return new Response(activeWorkerScript(), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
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
