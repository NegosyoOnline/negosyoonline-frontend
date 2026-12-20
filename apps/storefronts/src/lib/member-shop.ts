/* The Affiliate Shop's calls to Django (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B; backend branch feat/affiliate-shop-be). Every contract route is a POST to
   /storefront/v1/member/shop/<path>/ with {host, token, visitor_ip?} and the route's own fields; the member session travels as data and the browser never calls Django.
   The page scripts call this storefront's proxy, /dashboard/shop/api/<rest>, which has an allow-list (planOf). The route paths are in SHOP_ROUTES so one edit follows
   the backend. Same rules as src/lib/member-sales.ts: a missing secret, a timeout or an answer that is not JSON is "failed". Never logs a token. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

export const SHOP_ROUTES = {
  products: "shop/products",
  quote: "shop/quote",
  place: "shop/orders/place",
  pay: (id: string) => `shop/orders/${id}/pay`,
  recipients: "shop/recipients",
  recipientAdd: "shop/recipients/add",
  recipientArchive: (id: string) => `shop/recipients/${id}/archive`,
  orders: "shop/orders",
  order: (id: string) => `shop/orders/${id}`,
} as const;

type Obj = Record<string, unknown>;
export type Plan = { path: string; payload: Obj; multipart: boolean };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});

/** The cart and recipient fields a quote or an order may carry; anything else is dropped before it reaches Django. */
const QUOTE_KEYS = ["lines", "address"];

/** The contract call for a browser call, or null when the allow-list does not have it. `segments` are the path after /dashboard/shop/api/.
    Reads: products, orders, orders/<id>, recipients. Writes: quote, recipients (add), recipients/<id>/archive, orders/<id>/pay (Pay again) and orders (the place call, multipart). */
export function planOf(method: string, segments: readonly string[], body: unknown = null): Plan | null {
  const rest = segments.join("/");
  const b = obj(body);
  if (method === "GET" && rest === "products") return { path: SHOP_ROUTES.products, payload: {}, multipart: false };
  if (method === "GET" && rest === "orders") return { path: SHOP_ROUTES.orders, payload: {}, multipart: false };
  if (method === "GET" && segments.length === 2 && segments[0] === "orders" && ID.test(segments[1]) && segments[1] !== "place") return { path: SHOP_ROUTES.order(segments[1]), payload: {}, multipart: false };
  if (method === "POST" && rest === "quote") {
    const payload: Obj = {};
    for (const k of QUOTE_KEYS) if (b[k] !== undefined) payload[k] = b[k];
    return { path: SHOP_ROUTES.quote, payload, multipart: false };
  }
  if (method === "GET" && rest === "recipients") return { path: SHOP_ROUTES.recipients, payload: {}, multipart: false };
  if (method === "POST" && rest === "recipients") {
    const payload: Obj = {};
    for (const k of ["name", "mobile"]) if (typeof b[k] === "string") payload[k] = (b[k] as string).slice(0, 120);
    if (typeof b.email === "string") payload.email = b.email.slice(0, 254);
    if (b.address && typeof b.address === "object" && !Array.isArray(b.address)) payload.address = b.address;
    return { path: SHOP_ROUTES.recipientAdd, payload, multipart: false };
  }
  if (method === "POST" && segments.length === 3 && segments[0] === "recipients" && ID.test(segments[1]) && segments[2] === "archive") return { path: SHOP_ROUTES.recipientArchive(segments[1]), payload: {}, multipart: false };
  if (method === "POST" && segments.length === 3 && segments[0] === "orders" && ID.test(segments[1]) && segments[1] !== "place" && segments[2] === "pay") return { path: SHOP_ROUTES.pay(segments[1]), payload: {}, multipart: false };
  if (method === "POST" && rest === "orders") return { path: SHOP_ROUTES.place, payload: b, multipart: true };
  return null;
}

/** The statuses Django may answer that the page scripts understand; the body is passed on. Anything else is "failed". */
export const PASS = new Set([200, 201, 400, 401, 403, 404, 409, 413, 422, 429, 503]);
const TIMEOUT_MS = 15000;

export type ShopArgs = { host: string; token: string; visitor_ip?: string; plan: Plan; form?: FormData };
export type ShopAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };
type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django. A multipart plan sends `form` (the browser's fields and proof file) with host, token and visitor_ip added; any other plan sends JSON. */
export async function memberShop(a: ShopArgs, c: Calls & { env: Env }): Promise<ShopAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: shop call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json" };
  let body: FormData | string;
  if (a.plan.multipart && a.form) {
    const form = new FormData();
    for (const [k, v] of a.form.entries()) if (k !== "host" && k !== "token" && k !== "visitor_ip") form.append(k, v);
    form.append("host", a.host);
    form.append("token", a.token);
    if (a.visitor_ip) form.append("visitor_ip", a.visitor_ip);
    body = form;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ ...a.plan.payload, host: a.host, token: a.token, ...(a.visitor_ip ? { visitor_ip: a.visitor_ip } : {}) });
  }
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/${a.plan.path}/`, { method: "POST", headers, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { state: "failed" };
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return { state: "failed" };
  }
  if (!PASS.has(response.status)) {
    log(`the API answered ${response.status}`);
    return { state: "failed" };
  }
  return { state: "ok", status: response.status, body: json };
}
