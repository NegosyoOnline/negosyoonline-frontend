/* /dashboard/offline/: the one page the worker keeps and shows when a dashboard page cannot load offline (ClickUp z8uq9mte70, A2). Public, the same for everyone, no
   member data and no script. Only the member host of a served site; anywhere else the neutral 404. */
import { htmlResponse } from "../../../lib/html.ts";
import { appName, onInstallHost, themeColor } from "../../../lib/pwa.ts";
import { siteFor } from "../../../lib/site.ts";
import { neutralNotFound } from "../../../views/neutral.ts";
import { offlineDocument } from "../../../views/sante/pwa.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (!onInstallHost(request)) return neutralNotFound();
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  return htmlResponse(offlineDocument(appName(site), themeColor(site)));
}

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
