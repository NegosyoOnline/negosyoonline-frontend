/* "Orders from your link" (ORDERS-MENU, z8uq9mwhfr): the rows of the backend's POST member/sales/ (apps/members/api_member_sales.py), read on the server and drawn as My Purchases cards
   (src/views/sante/pack-purchases.ts). The list row has no payment method and no paid, shipped or delivered date: the card shows those steps without a date. A wrong shape is "no rows". */
type Obj = Record<string, unknown>;
const rec = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);

export type LinkOrder = {
  id: string; number: string; placed_at: string; member_name: string;
  /** regular, sale_a or sale_b; "" for none. */
  package: string;
  /** "canister_shaker" for a January 2027 canister order; "" otherwise, or from an older API. */
  contents?: string;
  /** Integer centavos. */
  total: number;
  /** review, rejected, ready, shipped, delivered or returned. */
  status: string;
  needs_attention: boolean; state_version: number | null; missing_address: boolean;
};
export type LinkPage = { rows: LinkOrder[]; has_more: boolean };

/** How many pages (10 orders each) My Purchases reads: at most 50 orders. */
export const LINK_PAGES = 5;

export function parseLinkPage(body: unknown): LinkPage | null {
  if (!rec(body) || !Array.isArray(body.rows)) return null;
  const rows: LinkOrder[] = [];
  for (const o of body.rows) {
    if (!rec(o) || typeof o.id !== "string" || !o.id || typeof o.number !== "string" || typeof o.total !== "number" || !Number.isFinite(o.total)) return null;
    rows.push({
      id: o.id, number: o.number, placed_at: str(o.placed_at), member_name: str(o.member_name), package: str(o.package), ...(o.contents === "canister_shaker" ? { contents: o.contents } : {}), total: Math.round(o.total), status: str(o.status),
      needs_attention: o.needs_attention === true, state_version: typeof o.state_version === "number" && Number.isInteger(o.state_version) ? o.state_version : null, missing_address: o.missing_address === true,
    });
  }
  return { rows, has_more: body.has_more === true };
}
