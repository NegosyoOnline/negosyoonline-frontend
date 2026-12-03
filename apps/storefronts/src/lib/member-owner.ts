/* The store owner's calls to Django (ClickUp z8uq9mpr5g, S0 of the sales menus; backend router apps/storefront owner, branch feat/sante-owner-link-s0).
   The browser never calls Django: the page scripts (public/assets/sante/js/owner-dash.js) call this storefront's own proxy,
   /dashboard/store/api/<rest>. Every contract route is a POST to /storefront/v1/member/owner/<path>/ with {host, token, visitor_ip?}; the member
   session travels as data. Django answers one and the same 404 to everything that is not the owner (unknown host, no or dead session, a member
   who is not the owner, no link), so the proxy turns a 404 into the same 404 and reveals nothing.

   The proxy is an allow-list: planOf() answers null for any browser call it does not know, and nothing reaches Django. S0 has one route (ping);
   later slices (Orders, Contacts, Inbox, SMS, Prospects) add their own here. Same rules as src/lib/member-sms.ts. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

type Obj = Record<string, unknown>;

/** One browser call, turned into a contract call. `adapt` turns the contract's answer into the shape the script reads. */
export type Plan = { path: string; payload: Obj; adapt: (body: unknown) => unknown };
const same = (b: unknown): unknown => b;

/** The contract call for a browser call, or null when the allow-list does not have it. `segments` are the path after /dashboard/store/api/. */
export function planOf(method: string, segments: readonly string[], _query: Record<string, string>, _body: unknown): Plan | null {
  if (segments.length === 0 || segments.length > 8) return null;
  const rest = segments.join("/");
  if (method === "GET" && rest === "ping") return { path: "ping", payload: {}, adapt: same };
  return null;
}

/** The statuses Django may answer that the page scripts understand; the body is passed on. Anything else is "failed". */
export const PASS = new Set([200, 201, 400, 404, 409, 413, 422, 429, 503]);

const TIMEOUT_MS = 10000;

export type OwnerArgs = { host: string; token: string; visitor_ip?: string; plan: Plan };
export type OwnerAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };

type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django for the browser. Never logs a token. */
export async function memberOwner(a: OwnerArgs, c: Calls & { env: Env }): Promise<OwnerAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: owner call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const payload = { ...a.plan.payload, host: a.host, token: a.token, ...(a.visitor_ip ? { visitor_ip: a.visitor_ip } : {}) };
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/owner/${a.plan.path}/`, {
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
  if (response.status === 404) return { state: "ok", status: 404, body: { error: { code: "not_found", message: "Not found." } } };
  return { state: "ok", status: response.status, body: response.status === 200 || response.status === 201 ? a.plan.adapt(body) : body };
}
