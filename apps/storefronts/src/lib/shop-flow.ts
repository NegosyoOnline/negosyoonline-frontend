/* The Affiliate Shop pages and their proxy (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B). Same rules as the other member pages (src/lib/sales-flow.ts): a dead
   session clears the cookie and goes to the store home. The pages are for a legacy affiliate only: a member whose /me does not say capabilities.affiliate (SANTE adds it),
   and a store owner, get the neutral 404, as if the route did not exist. Django enforces the same on every shop route. */
import { randomBytes } from "node:crypto";
import { redirect } from "./member.ts";
import { session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import type { Member } from "./django.ts";
import { htmlResponse } from "./html.ts";
import { memberShop, planOf, SHOP_ROUTES } from "./member-shop.ts";
import { parseOrder, parseOrders, parseProducts, parseRecipients } from "./shop-types.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { ORDERS_STYLES, SHOP_ORDERS_PATH, SHOP_SCRIPTS, SHOP_STYLES, orderContent, ordersContent, shopContent } from "../views/sante/shop.ts";

/** Whether the member is a legacy affiliate: true only when the backend says so (capabilities.affiliate); a missing field is false. */
export function isAffiliate(member: { capabilities?: object } | null | undefined): boolean {
  return (member?.capabilities as Record<string, unknown> | undefined)?.affiliate === true;
}

type Gate = { member: Member } | { response: Response };
async function gate(d: Dash): Promise<Gate> {
  const s = await session(d);
  if ("response" in s) return s;
  if (!isAffiliate(s.member)) return { response: neutralNotFound() };
  return s;
}

const args = (d: Dash) => ({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip });
const doc = (d: Dash, g: { member: Member }, title: string, content: ReturnType<typeof ordersContent>, scripts: string[], styles: string[]) =>
  htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title, member: g.member.full_name, current: "shop", content, scripts, styles }));

/** Django's answer for a read: the body, or the response that ends the request (401 signed out, 404 neutral, anything else try again). */
async function read(d: Dash, path: string): Promise<{ body: unknown } | { response: Response }> {
  const a = await memberShop({ ...args(d), plan: { path, payload: {}, multipart: false } }, d.calls);
  if (a.state !== "ok") return { response: tryAgain() };
  if (a.status === 401) return { response: signedOut(d) };
  if (a.status === 404 || a.status === 403) return { response: neutralNotFound() };
  if (a.status !== 200) return { response: tryAgain() };
  return { body: a.body };
}

/** GET /dashboard/shop/: the one-page order builder. The products are read here, so the cards are in the page. */
export async function shopPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const [r, rcp] = await Promise.all([read(d, SHOP_ROUTES.products), read(d, SHOP_ROUTES.recipients)]);
  if ("response" in r) return r.response;
  const parsed = parseProducts(r.body);
  if (!parsed) return tryAgain();
  /* the saved recipients are a convenience: a failed read shows the page without the picker */
  const recipients = "body" in rcp ? parseRecipients(rcp.body) ?? [] : [];
  const content = shopContent({ products: parsed.products, recipients, idempotency_key: randomBytes(18).toString("base64url"), name: g.member.full_name, mobile: g.member.mobile, email: g.member.email });
  return doc(d, g, "Shop", content, SHOP_SCRIPTS, SHOP_STYLES);
}

/** GET /dashboard/shop/return/?order=<id>: where Xendit sends the buyer back. It goes to the order page, behind the same gate. */
export async function shopReturnPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const id = new URL(d.call.request.url).searchParams.get("order") ?? "";
  return redirect(/^[A-Za-z0-9_-]{1,64}$/.test(id) ? `${SHOP_ORDERS_PATH}${id}/` : SHOP_ORDERS_PATH);
}

/** GET /dashboard/shop/orders/: the affiliate's own orders. `?placed=<number>` is the note after a placed order (the number only, never trusted as data: shape-checked). */
export async function shopOrdersPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await read(d, SHOP_ROUTES.orders);
  if ("response" in r) return r.response;
  const rows = parseOrders(r.body);
  if (!rows) return tryAgain();
  const placed = new URL(d.call.request.url).searchParams.get("placed") ?? "";
  return doc(d, g, "My orders", ordersContent(rows, /^[A-Za-z0-9-]{1,24}$/.test(placed) && rows.some((x) => x.order_number === placed) ? placed : ""), [], ORDERS_STYLES);
}

/** GET /dashboard/shop/orders/<id>/: one of the affiliate's orders. */
export async function shopOrderPage(d: Dash, id: string): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return neutralNotFound();
  const r = await read(d, SHOP_ROUTES.order(id));
  if ("response" in r) return r.response;
  const order = parseOrder(r.body);
  if (!order) return tryAgain();
  return doc(d, g, `Order ${order.order_number}`, orderContent(order), ["js/shop-return.js"], ORDERS_STYLES);
}

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

/** The proof is capped by Vercel's body limit (src/lib/pack-api.ts PROOF_MAX_BYTES); the other fields add a little. */
const BODY_MAX = 4_600_000;

/** /dashboard/shop/api/<rest>: the page script's calls (quote, place), passed to Django when the allow-list has them. A signed-out browser is a 401. */
export async function shopApi(d: Dash, segments: readonly string[]): Promise<Response> {
  const method = d.call.request.method.toUpperCase();
  if (planOf(method, segments) === null) return refusal(404, "not_found", "Not found.");
  if (!d.call.member_token) return refusal(401, "signed_out", "Please sign in again.");
  let body: unknown = null;
  let form: FormData | undefined;
  if (method === "POST") {
    const type = d.call.request.headers.get("content-type") ?? "";
    const length = Number(d.call.request.headers.get("content-length") ?? "0");
    if (length > BODY_MAX) return refusal(413, "too_large", "That is too large to send.");
    try {
      if (type.startsWith("multipart/form-data")) {
        form = await d.call.request.formData();
        let bytes = 0;
        for (const [, v] of form.entries()) bytes += typeof v === "string" ? v.length : v.size;
        if (bytes > BODY_MAX) return refusal(413, "too_large", "That is too large to send.");
      } else {
        const text = await d.call.request.text();
        if (text.length > 20_000) return refusal(413, "too_large", "That is too large to send.");
        if (text.trim()) body = JSON.parse(text);
      }
    } catch {
      return refusal(400, "bad_request", "The request could not be read.");
    }
    if (body !== null && (typeof body !== "object" || Array.isArray(body))) return refusal(400, "bad_request", "The request could not be read.");
  }
  const plan = planOf(method, segments, body);
  if (plan === null) return refusal(404, "not_found", "Not found.");
  if (plan.multipart && !form) return refusal(400, "bad_request", "The request could not be read.");
  const answer = await memberShop({ ...args(d), plan, form }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}
