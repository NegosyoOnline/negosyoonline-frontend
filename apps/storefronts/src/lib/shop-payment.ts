/* The Affiliate Shop's payment seam. The server lists the open methods (POST shop/payment/ -> {methods, accounts}); only bank or e-wallet transfer with a proof is open
   now, because the final methods await Coach Ed (plan v1, Q1; the Supervisor accepted "transfer with a proof now, Xendit behind the seam"). This file holds what the page
   can draw for each kind: add a kind here (and its sheet in views/sante/shop.ts) when the server opens it. A kind the page cannot draw is left out, never shown broken. */
import type { ShopPayment } from "./shop-types.ts";

export type ShopPaymentKind = "transfer";
export const DRAWABLE: Record<ShopPaymentKind, { label: string }> = {
  transfer: { label: "Bank or e-wallet transfer" },
  /* xendit (GCash, Maya, card on the site's own key) joins here when Coach Ed switches it on for the shop. */
};

/** The methods to draw: the server's open ones that this page knows how to draw. */
export function drawableMethods(p: ShopPayment | null): { kind: ShopPaymentKind; label: string }[] {
  const out: { kind: ShopPaymentKind; label: string }[] = [];
  for (const m of p?.methods ?? []) if (m.kind in DRAWABLE) out.push({ kind: m.kind as ShopPaymentKind, label: DRAWABLE[m.kind as ShopPaymentKind].label });
  return out;
}
