/* The My Purchases receipt modal (ClickUp z8uq9mpxgr, ruling SANTE-MY-PURCHASES-TWC-UI, Coach Ed 2026-12-04).
   Ported from TWCinc app/dashboard/templates/dashboard/purchases/_receipt_card.html, _receipt_fragment.html and receipt.html, with their
   mp-rc rules (app/static/dashboard/subscriber/css/purchases.css) and the "View receipt" opener (purchases.js), in the Santé colours.
   TWCinc fetched the receipt fragment from its server into a Bootstrap modal; here the page carries every receipt as one JSON block
   and public/assets/sante/js/pack-receipt.js draws the card from it, so nothing is fetched. Left out on purpose: every order action but Print.

   Contract with the My Purchases list: each purchase row has a button data-mp-receipt="<order_number>", and the page has receiptModal()
   once and receiptsData(...) once. The list page links RECEIPT_STYLES in its head and RECEIPT_SCRIPTS at the foot. */
import { safe, type Markup } from "../../lib/html.ts";

export const RECEIPT_STYLES = ["css/pack-receipt.css"];
export const RECEIPT_SCRIPTS = ["js/pack-receipt.js"];
export const RECEIPTS_JSON_ID = "mp-receipts";

/** One order's receipt, as the page's JSON block carries it. Money is shown as given: a string ("1,488.00", "FREE") is kept, a number is
    formatted to two places. Dates are ISO text (shown as Manila time) or ready text. Every field but number and total is optional. */
export type ReceiptData = {
  number: string;
  placed_at?: string;
  /** "verified" and "paid" stamp the card PAID; "pending" and "under_review" show amber; "rejected" and "failed" red; else grey. */
  payment_status?: string;
  payment_status_label?: string;
  payment_method?: string;
  items?: { name: string; qty?: number; unit_price?: string | number; line_total?: string | number }[];
  subtotal?: string | number;
  shipping?: string | number;
  discount?: string | number;
  total: string | number;
  shipping_name?: string;
  shipping_address?: string;
  shipping_phone?: string;
  courier?: string;
  tracking?: string;
};

/** The JSON block. "<", ">", "&" and the two line separators are escaped, so no value can end the tag or the line. */
export function receiptsData(receipts: Record<string, ReceiptData>): Markup {
  const json = JSON.stringify(receipts)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp("\\" + "u2028", "g"), "\\" + "u2028") // built from pieces so no line separator sits in this source
    .replace(new RegExp("\\" + "u2029", "g"), "\\" + "u2029");
  return safe(`<script type="application/json" id="${RECEIPTS_JSON_ID}">${json}</script>`);
}

/** The modal's shell, hidden until a [data-mp-receipt] button is clicked. The card is drawn into #mp-rcm-body by pack-receipt.js. */
export function receiptModal(): string {
  return `<div class="mp-rcm" id="mp-rcm" hidden>
  <div class="mp-rcm-backdrop" data-mp-rcm-close></div>
  <div class="mp-rcm-dialog" id="mp-rcm-dialog" role="dialog" aria-modal="true" aria-labelledby="mp-rcm-title">
    <h2 class="mp-rcm-sr" id="mp-rcm-title">Receipt</h2>
    <button type="button" class="mp-rcm-x" id="mp-rcm-x" data-mp-rcm-close aria-label="Close receipt">&times;</button>
    <div class="mp-rcm-body" id="mp-rcm-body"></div>
  </div>
</div>`;
}
