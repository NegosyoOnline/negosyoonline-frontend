/* The TWC team look (ClickUp z8uq9mte7t). The Santé site, and only that site, is shown as the site of TWC (Techno Wealth Creators), a team of
   independent Santé distributors. The gate is the site record: the site that STOREFRONT_MEMBER_HOST names (src/lib/member-host.ts), found by its
   id. It does not read the request host, so it works before and after the site's custom host moves to the team's domain. Every other store, the
   dashboard and the funnels keep their look. */
import type { Site } from "./django.ts";
import { isMemberSite } from "./member-host.ts";

/** Whether `site` takes the TWC look. */
export function isTwcSite(site: Pick<Site, "id">): Promise<boolean> {
  return isMemberSite(site);
}
