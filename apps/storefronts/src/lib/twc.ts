/* The TWC team look (ClickUp z8uq9mte7t). The Santé site, and only that site, is shown as the site of TWC (Techno Wealth Creators), a team of
   independent Santé distributors. The gate is the site record: the site that STOREFRONT_MEMBER_HOST names (src/lib/member-host.ts), found by its
   id. It does not read the request host, so it works before and after the site's custom host moves to the team's domain. Every other store, the
   dashboard and the funnels keep their look. */
import type { Site } from "./django.ts";
import { fetchPack } from "./django.ts";
import { storefrontEnv } from "./env.ts";
import { isMemberSite } from "./member-host.ts";
import { CHECKOUT_PATH, pesos } from "../views/sante/pack-page.ts";

/** Whether `site` takes the TWC look. */
export function isTwcSite(site: Pick<Site, "id">): Promise<boolean> {
  return isMemberSite(site);
}

/** The Membership Pack as the team pages offer it: the price from the existing pack read (never written here) and, when the pack can be
    bought now, the existing checkout path. null when the pack is off or the read failed: the pages then show no price and no join button. */
export type TwcOffer = { price: string; checkout: string | null; canister?: boolean };

/** "₱1,488.00" as "₱1,488"; a price with centavos keeps them. */
export function pricePhrase(centavos: number): string {
  return pesos(centavos).replace(/\.00$/, "");
}

export async function twcOffer(host: string): Promise<TwcOffer | null> {
  const pack = await fetchPack(host, storefrontEnv()).catch(() => null);
  if (!pack) return null;
  return { price: pricePhrase(pack.price_centavos), checkout: pack.available ? CHECKOUT_PATH : null, ...(pack.contents === "canister_shaker" ? { canister: true } : {}) };
}
