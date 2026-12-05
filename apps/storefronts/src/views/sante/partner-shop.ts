/* Where every Shop link of the public home and the signed-out member menu goes: the store owner's own page on Santé's partner shop,
   https://partner.mysante.com/<owner_username> (Coach Ed, ROPD-SHOP-LINK-OWNER, 2026-12-05), so the sale is linked under the owner's
   account. The username comes from the public site read (owner_username), URL-encoded, no ?country=PH. With no username the link
   falls back to Santé's partner shop for the Philippines. Every link opens in a new tab, with no other parameter. */
export const PARTNER_SHOP_FALLBACK_URL = "https://partner.mysante.com/?country=PH";

export function partnerShopUrl(ownerUsername: string | undefined | null): string {
  const name = (ownerUsername ?? "").trim();
  return name ? `https://partner.mysante.com/${encodeURIComponent(name)}` : PARTNER_SHOP_FALLBACK_URL;
}
