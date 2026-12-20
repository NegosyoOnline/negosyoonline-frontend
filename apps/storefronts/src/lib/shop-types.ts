/* The Affiliate Shop's contract shapes in one file (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B). They are the backend's own answers on branch
   feat/affiliate-shop-be (apps/shop/api_affiliate.py, apps/shop/quote.py): every route is a POST to /storefront/v1/member/shop/<path>/ with {host, token, visitor_ip}.
   Adjust a shape here and nowhere else. A parser answers null for a wrong shape (the page then says "try again"), and never trusts a total: the server reprices
   every order.

   Prices: the server charges an affiliate the SRP less a configurable discount (`discount_pct`, 0 allowed). A product carries `srp_centavos` and `price_centavos`
   (what the affiliate pays); when price_centavos is below srp_centavos the SRP is shown small, muted and struck through. The client never computes a discount. */

import { xenditPayUrl } from "./pack-api.ts";

export type ShopProduct = {
  id: string;
  code: string;
  name: string;
  category: string;
  short_description: string;
  image_url: string | null;
  variant_label: string;
  packaging: string;
  srp_centavos: number;
  /** What the affiliate pays per unit, as the server worked it out. */
  price_centavos: number;
  /** False until the product has its shipping inputs: it cannot be ordered yet. */
  shipping_ready: boolean;
};
export type ShopProducts = { products: ShopProduct[]; discount_pct: number };

/** POST quote/ {lines:[{id, qty}], address?} -> the priced cart. A line answers what the buyer pays (`line_total_centavos`) and its own problem (`available` false, `error`). */
export type ShopQuoteLine = { id: string; code: string; name: string; quantity: number; available: boolean; error: string; unit_srp_centavos: number; line_total_centavos: number };
export type ShopQuote = {
  ok: boolean;
  lines: ShopQuoteLine[];
  subtotal_centavos: number;
  shipping: {
    charged_centavos: number; estimated: boolean; available: boolean; error: string; note: string;
    /** Free shipping (ruling 2026-12-07): the server charges 0 when the order reaches the store owner's minimum. `more_for_free_centavos` is how much more the cart needs, as the server worked it out; null when there is no minimum or it is reached. */
    more_for_free_centavos: number | null;
  };
  total_centavos: number;
  /** "" while the cart cannot be ordered (`ok` false). Sent back with the order so a changed price is caught. */
  fingerprint: string;
  errors: string[];
};

/** POST orders/place/ (multipart) -> {order_id, order_number, replay, invoice_url}: `replay` is true when the same checkout was placed before. Payment is Xendit only (Coach Ed, 2026-12-07): `invoice_url` is Xendit's own address, "" when there is none. */
export type ShopOrderPlaced = { order_id: string; order_number: string; replay: boolean; invoice_url: string };

export type ShopOrderRow = {
  id: string;
  order_number: string;
  /** The tracker step: placed, confirmed, shipped, delivered or cancelled. */
  status: string;
  /** The raw payment status (the server's own words). Read `payment_state` instead. */
  payment_status: string;
  /** The four values the page reads: awaiting_payment, verified, expired or cancelled. */
  payment_state: string;
  subtotal_centavos: number;
  shipping_charged_centavos: number;
  total_centavos: number;
  created_at: string;
};

export type ShopOrderLine = { code: string; name: string; quantity: number; srp_centavos: number; line_srp_total_centavos: number; line_charged_centavos: number };
export type ShopOrderDetail = ShopOrderRow & {
  receiver_name: string;
  receiver_mobile: string;
  delivery_address: string;
  courier: string;
  tracking_no: string;
  shipped_on: string;
  delivered_on: string;
  cancel_note: string;
  /** The open Xendit invoice while the order awaits payment, "" otherwise. */
  invoice_url: string;
  /** True once the order is marked returned to sender (final). */
  returned: boolean;
  /** True when the server lets the buyer open a new invoice for an expired payment. */
  can_pay_again: boolean;
  lines: ShopOrderLine[];
};

type Obj = Record<string, unknown>;
const rec = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const int = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

export function parseProducts(body: unknown): ShopProducts | null {
  if (!rec(body) || !Array.isArray(body.products)) return null;
  const products: ShopProduct[] = [];
  for (const p of body.products) {
    if (!rec(p)) return null;
    const srp = int(p.srp_centavos), price = int(p.price_centavos);
    if (srp === null || price === null || typeof p.id !== "string" || !p.id || typeof p.name !== "string") return null;
    products.push({
      id: p.id, code: str(p.code), name: p.name, category: str(p.category), short_description: str(p.short_description),
      image_url: typeof p.image_url === "string" && /^https:\/\//.test(p.image_url) ? p.image_url : null,
      variant_label: str(p.variant_label), packaging: str(p.packaging), srp_centavos: srp, price_centavos: price, shipping_ready: p.shipping_ready === true,
    });
  }
  return { products, discount_pct: typeof body.discount_pct === "number" ? body.discount_pct : 0 };
}

export function parseQuote(body: unknown): ShopQuote | null {
  if (!rec(body) || !Array.isArray(body.lines) || !rec(body.shipping)) return null;
  const lines: ShopQuoteLine[] = [];
  for (const l of body.lines) {
    if (!rec(l) || typeof l.id !== "string") return null;
    const q = int(l.quantity), u = int(l.unit_srp_centavos), t = int(l.line_total_centavos);
    if (q === null || u === null || t === null) return null;
    lines.push({ id: l.id, code: str(l.code), name: str(l.name), quantity: q, available: l.available === true, error: str(l.error), unit_srp_centavos: u, line_total_centavos: t });
  }
  const s = body.shipping, sub = int(body.subtotal_centavos), total = int(body.total_centavos), charged = int(s.charged_centavos);
  if (sub === null || total === null || charged === null) return null;
  return {
    ok: body.ok === true, lines, subtotal_centavos: sub, total_centavos: total, fingerprint: str(body.fingerprint),
    shipping: { charged_centavos: charged, estimated: s.estimated === true, available: s.available !== false, error: str(s.error), note: str(s.note), more_for_free_centavos: int(s.more_for_free_centavos) },
    errors: Array.isArray(body.errors) ? body.errors.filter((e): e is string => typeof e === "string") : [],
  };
}

export function parsePlaced(body: unknown): ShopOrderPlaced | null {
  if (!rec(body) || typeof body.order_id !== "string" || typeof body.order_number !== "string") return null;
  return { order_id: body.order_id, order_number: body.order_number, replay: body.replay === true, invoice_url: xenditPayUrl(body.invoice_url) };
}

function parseRow(o: unknown): ShopOrderRow | null {
  if (!rec(o) || typeof o.id !== "string" || typeof o.order_number !== "string") return null;
  const sub = int(o.subtotal_centavos), ship = int(o.shipping_charged_centavos), total = int(o.total_centavos);
  if (sub === null || ship === null || total === null) return null;
  return { id: o.id, order_number: o.order_number, status: str(o.status), payment_status: str(o.payment_status), payment_state: str(o.payment_state, "awaiting_payment"), subtotal_centavos: sub, shipping_charged_centavos: ship, total_centavos: total, created_at: str(o.created_at) };
}

export function parseOrders(body: unknown): ShopOrderRow[] | null {
  if (!rec(body) || !Array.isArray(body.orders)) return null;
  const rows: ShopOrderRow[] = [];
  for (const o of body.orders) {
    const r = parseRow(o);
    if (!r) return null;
    rows.push(r);
  }
  return rows;
}

/** The address of an order as one line: the backend stores it as {line, barangay, city, province, zip, landmark}. */
function addressLine(v: unknown): string {
  if (typeof v === "string") return v;
  if (!rec(v)) return "";
  return [v.line, v.barangay, v.city, v.province, v.zip].map((x) => str(x).trim()).filter(Boolean).join(", ");
}

export function parseOrder(body: unknown): ShopOrderDetail | null {
  const row = parseRow(body);
  if (!row || !rec(body)) return null;
  const lines: ShopOrderLine[] = [];
  if (Array.isArray(body.lines)) {
    for (const l of body.lines) {
      if (!rec(l)) continue;
      lines.push({ code: str(l.code), name: str(l.name), quantity: int(l.quantity) ?? 0, srp_centavos: int(l.srp_centavos) ?? 0, line_srp_total_centavos: int(l.line_srp_total_centavos) ?? 0, line_charged_centavos: int(l.line_charged_centavos) ?? 0 });
    }
  }
  return {
    ...row, receiver_name: str(body.receiver_name), receiver_mobile: str(body.receiver_mobile), delivery_address: addressLine(body.delivery_address),
    courier: str(body.courier), tracking_no: str(body.tracking_no), shipped_on: str(body.shipped_on), delivered_on: str(body.delivered_on), cancel_note: str(body.cancel_note), invoice_url: xenditPayUrl(body.invoice_url), can_pay_again: body.can_pay_again === true, returned: body.returned === true, lines,
  };
}

/** A saved recipient (TWCinc's recipient book): the affiliate's own, this site only. POST recipients/ -> {recipients}; recipients/add/ {name, mobile, email?, address} -> the row; recipients/<id>/archive/ -> {archived}. */
export type ShopRecipient = { id: string; name: string; mobile: string; email: string; address: { line: string; barangay: string; city: string; province: string; zip: string; landmark: string } };

export function parseRecipient(r: unknown): ShopRecipient | null {
  if (!rec(r) || typeof r.id !== "string" || typeof r.name !== "string" || !rec(r.address)) return null;
  const a = r.address;
  return { id: r.id, name: r.name, mobile: str(r.mobile), email: str(r.email), address: { line: str(a.line), barangay: str(a.barangay), city: str(a.city), province: str(a.province), zip: str(a.zip), landmark: str(a.landmark) } };
}

export function parseRecipients(body: unknown): ShopRecipient[] | null {
  if (!rec(body) || !Array.isArray(body.recipients)) return null;
  return body.recipients.flatMap((r) => { const x = parseRecipient(r); return x ? [x] : []; });
}

/** The invoice a Pay again call answers: Xendit's own address, "" when there is none. */
export function parsePayAgain(body: unknown): string {
  return rec(body) ? xenditPayUrl(body.invoice_url) : "";
}
