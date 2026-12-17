/* The "View on Santé shop" link of a Product Information Center product (ClickUp z8uq9mv5h4, PIC-PARTNER-BRANDS): an info link to the product's official
   Santé PH shop page, where members see price and stock. It is not the order button (that one stays the Santé Mobile App). The address comes from the backend (shop_url),
   so the browser-side rule is strict: https, host exactly partner.mysante.com, no userinfo or port, the path /shop/premium/product/storefront-<code>, no query or fragment. Anything else is "" (no link). */
export const SHOP_LABEL = "View on Santé shop";
export const SHOP_HOST = "partner.mysante.com";
export const SHOP_PATH = "/shop/premium/product/storefront-";

export function shopUrl(raw: unknown): string {
  if (typeof raw !== "string" || !/^[^\s"'<>]+$/.test(raw)) return "";
  let u: URL;
  try { u = new URL(raw); } catch { return ""; }
  if (u.protocol !== "https:" || u.hostname !== SHOP_HOST || u.username || u.password || u.port || u.search || u.hash) return "";
  if (!u.pathname.startsWith(SHOP_PATH) || u.pathname.length === SHOP_PATH.length || !/^[A-Za-z0-9._-]+$/.test(u.pathname.slice(SHOP_PATH.length))) return "";
  return u.toString();
}
