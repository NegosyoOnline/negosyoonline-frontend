/* The Affiliate Shop's payment seam. Payment is Xendit only for a legacy affiliate (Coach Ed, 2026-12-07; GCash, Maya, card or bank on the store's own Xendit key), the
   Membership Pack's pattern: the order is placed, the buyer is sent to Xendit's invoice, and the order page is where Xendit sends them back. The bank or e-wallet transfer
   with a proof was removed for the Shop. A new method is one more entry here and its panel in views/sante/shop.ts; the page reads nothing else about a method. */
export type ShopPaymentKind = "xendit";
export const SHOP_PAYMENT: { kind: ShopPaymentKind; label: string; note: string } = {
  kind: "xendit",
  label: "GCash, Maya, card or bank",
  note: "After you place your order you are taken to Xendit, our secure payment page, to pay. Your order ships once the payment is confirmed.",
};

/** The payment states an order page shows, from the server's payment_status; an unknown one reads as "waiting" only while an invoice is open. */
export type PayPane = "waiting" | "paid" | "expired" | "cancelled" | "other";
export function payPane(paymentStatus: string, hasInvoice: boolean): PayPane {
  if (paymentStatus === "verified" || paymentStatus === "paid") return "paid";
  if (paymentStatus === "expired") return "expired";
  if (paymentStatus === "cancelled") return "cancelled";
  if (paymentStatus === "awaiting_payment" || paymentStatus === "pending_payment" || paymentStatus === "awaiting_xendit" || (paymentStatus === "pending_review" && hasInvoice)) return "waiting";
  return "other";
}
