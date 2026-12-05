/* A member's own closed sales, read only (ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw; backend apps/members/api_member_sales.py, branch feat/z8uq9m92fv-orders-rework-be).
   The browser never calls Django: public/assets/sante/js/member-sales.js calls this storefront's proxy, /dashboard/sales/api/<rest>. Every contract route is a POST to
   /storefront/v1/member/sales/ and /storefront/v1/member/sales/<order_id>/ with {host, token, visitor_ip?} and the route's own fields (status, q, page). Same rules as
   src/lib/member-sms.ts: an allow-list, a missing secret, a timeout or an answer that is not JSON is "failed". Two reads and two writes (add shipping details to an order of theirs that has none; update the buyer's email or mobile). */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

type Obj = Record<string, unknown>;
export type Plan = { path: string; payload: Obj };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const ADDRESS_BODY = ["receiver_name", "receiver_mobile", "line", "province", "city", "barangay", "landmark", "postal_code", "zip"];
const STATUS = /^(review|rejected|verified|ready|shipped|delivered|needs_attention|rejected_rts)$/;

/** The contract call for a browser call, or null when the allow-list does not have it. `segments` are the path after /dashboard/sales/api/. Only GET sales and GET sales/<id>. */
export function planOf(method: string, segments: readonly string[], query: Record<string, string>, body: unknown = null): Plan | null {
  if (method === "POST" && segments.length === 3 && segments[0] === "sales" && ID.test(segments[1]) && segments[2] === "address") {
    /* Add shipping details (ORDERS-ADD-SHIPPING-WHO): the referring member encodes the address of a buyer who gave none. Only the contract's own fields pass; Django checks them. */
    const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Obj) : {};
    const payload: Obj = {};
    for (const k of ADDRESS_BODY) if (typeof b[k] === "string") payload[k] = (b[k] as string).slice(0, 200);
    if (typeof b.state_version === "number" && Number.isInteger(b.state_version)) payload.state_version = b.state_version;
    return { path: `sales/${segments[1]}/address`, payload };
  }
  if (method === "POST" && segments.length === 3 && segments[0] === "sales" && ID.test(segments[1]) && segments[2] === "contact") {
    /* Update the buyer's email or mobile (ORDERS-LOCAL-FEEDBACK-5): only the contract's two fields pass; Django checks them and the referring-member rule. */
    const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Obj) : {};
    const payload: Obj = {};
    for (const k of ["new_email", "new_mobile"]) if (typeof b[k] === "string") payload[k] = (b[k] as string).slice(0, 254);
    return { path: `sales/${segments[1]}/contact`, payload };
  }
  if (method !== "GET" || segments[0] !== "sales") return null;
  if (segments.length === 1) {
    const payload: Obj = {};
    if (query.status !== undefined && STATUS.test(query.status)) payload.status = query.status;
    if (query.q !== undefined && query.q.trim() !== "") payload.q = query.q.trim().slice(0, 120);
    if (query.page !== undefined && /^[0-9]{1,5}$/.test(query.page) && Number(query.page) > 0) payload.page = Number(query.page);
    return { path: "sales", payload };
  }
  if (segments.length === 2 && ID.test(segments[1])) return { path: `sales/${segments[1]}`, payload: {} };
  return null;
}

/** The browser's query: plain keys with short values, at most 6. Anything else is dropped. */
export function queryOf(search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of search) {
    if (Object.keys(out).length >= 6) break;
    if (/^[a-z_]{1,32}$/.test(key) && value.length <= 200) out[key] = value;
  }
  return out;
}

/** The statuses Django may answer that the page script understands; the body is passed on. Anything else is "failed". */
export const PASS = new Set([200, 400, 401, 404, 409, 422, 429, 503]);
const TIMEOUT_MS = 10000;

export type SalesArgs = { host: string; token: string; visitor_ip?: string; plan: Plan };
export type SalesAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };
type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django for the browser. Never logs a token. */
export async function memberSales(a: SalesArgs, c: Calls & { env: Env }): Promise<SalesAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: sales call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const payload = { ...a.plan.payload, host: a.host, token: a.token, ...(a.visitor_ip ? { visitor_ip: a.visitor_ip } : {}) };
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/${a.plan.path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { state: "failed" };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return { state: "failed" };
  }
  if (!PASS.has(response.status)) {
    log(`the API answered ${response.status}`);
    return { state: "failed" };
  }
  return { state: "ok", status: response.status, body };
}
