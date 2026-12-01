/* The distributor's SMS Marketing calls to Django (ClickUp z8uq9mn1rd, backend task BE-2, branch feat/z8uq9mn1qg-distributor-sms).
   The browser never calls Django: the page scripts (public/assets/sante/js/sms-*.js) call this storefront's own proxy,
   /dashboard/sms/api/<rest>, and the proxy calls Django server-to-server with the server credential and the member session
   (the same rules as src/lib/pack-api.ts: the session travels as data, a missing secret, a timeout or an answer of the wrong
   shape is "failed", a 404 is "unavailable").

   The proxy is an allow-list. A browser path that is not in ROUTES is a 404 and nothing reaches Django; an id in a path is
   one of Django's own ids and nothing else. The answers are passed through as Django gave them (a JSON body, a status from
   PASS), because the ported dash scripts read them in the dash's own shapes.

   WAITING ON THE BE-2 CONTRACT (docs/runbooks/distributor-sms.md on that branch): `djangoPath` and `djangoPayload` below are
   the one place that knows how a browser call becomes a Django call. They are provisional until the contract is posted. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

export type Method = "GET" | "POST" | "PATCH" | "DELETE";

const ID = "[A-Za-z0-9_-]{1,64}";

/** The browser paths the proxy passes on, after /dashboard/sms/api/. `:id` is one Django id. Each line: the methods, the path. */
export const ROUTES: readonly { methods: readonly Method[]; pattern: RegExp }[] = [
  // the Inbox: conversations of the distributor's own texts
  { methods: ["GET"], pattern: /^inquiries\/channels$/ },
  { methods: ["GET"], pattern: /^inquiries\/unread$/ },
  { methods: ["GET"], pattern: /^inquiries\/conversations$/ },
  { methods: ["GET"], pattern: new RegExp(`^inquiries/conversations/${ID}$`) },
  { methods: ["POST"], pattern: new RegExp(`^inquiries/conversations/${ID}/(reply|close|reopen|read)$`) },
  { methods: ["GET"], pattern: /^inquiries\/sms\/status$/ },
  { methods: ["POST"], pattern: /^inquiries\/sms\/compose$/ },
  // Bulk SMS and Schedule SMS
  { methods: ["GET"], pattern: /^inquiries\/sms\/bulk\/status$/ },
  { methods: ["POST"], pattern: /^inquiries\/sms\/bulk\/(audience|preview|test)$/ },
  { methods: ["GET", "POST"], pattern: /^inquiries\/sms\/bulk\/batches$/ },
  { methods: ["GET"], pattern: new RegExp(`^inquiries/sms/bulk/batches/${ID}$`) },
  { methods: ["POST"], pattern: new RegExp(`^inquiries/sms/bulk/batches/${ID}/(stop|continue)$`) },
  { methods: ["GET", "POST"], pattern: /^inquiries\/sms\/bulk\/scheduled$/ },
  { methods: ["GET", "PATCH"], pattern: new RegExp(`^inquiries/sms/bulk/scheduled/${ID}$`) },
  { methods: ["POST"], pattern: new RegExp(`^inquiries/sms/bulk/scheduled/${ID}/cancel$`) },
  // Contacts and groups, and the two-step CSV upload
  { methods: ["GET"], pattern: /^contacts\/status$/ },
  { methods: ["GET", "POST"], pattern: /^contacts$/ },
  { methods: ["GET", "PATCH", "DELETE"], pattern: new RegExp(`^contacts/${ID}$`) },
  { methods: ["GET", "POST"], pattern: /^contacts\/groups$/ },
  { methods: ["PATCH", "DELETE"], pattern: new RegExp(`^contacts/groups/${ID}$`) },
  { methods: ["POST"], pattern: /^contacts\/upload\/(check|save)$/ },
];

/** The path of a request after /dashboard/sms/api/, cleaned, when the allow-list has it for this method; else null. */
export function routeOf(method: string, segments: readonly string[]): string | null {
  if (segments.length === 0 || segments.length > 8) return null;
  const rest = segments.join("/");
  for (const route of ROUTES) if (route.pattern.test(rest) && (route.methods as readonly string[]).includes(method)) return rest;
  return null;
}

/** The query a browser sent: plain keys with short values, at most 12 of them. Anything else is dropped. */
export function queryOf(search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of search) {
    if (Object.keys(out).length >= 12) break;
    if (/^[a-z_]{1,32}$/.test(key) && value.length <= 200) out[key] = value;
  }
  return out;
}

/** The statuses Django may answer that the page scripts understand; the body is passed on. Anything else is "failed". */
export const PASS = new Set([200, 201, 400, 401, 403, 404, 409, 413, 422, 423, 429, 503]);

const TIMEOUT_MS = 10000;
const UPLOAD_TIMEOUT_MS = 30000;

export type SmsArgs = { host: string; token: string; method: Method; rest: string; query: Record<string, string>; body: unknown };
export type SmsAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };

/* PROVISIONAL (waiting on the BE-2 contract): every call is a POST to /storefront/v1/member/sms/<rest>/ with {host, token, ...} as data. */
export const djangoPath = (rest: string): string => `member/sms/${rest}`;
export function djangoPayload(a: SmsArgs): Record<string, unknown> {
  const body = typeof a.body === "object" && a.body !== null && !Array.isArray(a.body) ? (a.body as Record<string, unknown>) : {};
  return { host: a.host, token: a.token, method: a.method, query: a.query, ...body };
}

type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django for the browser. Never logs a token, a number or a text. */
export async function memberSms(a: SmsArgs, c: Calls & { env: Env }): Promise<SmsAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: sms call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/${djangoPath(a.rest)}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(djangoPayload(a)),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(a.rest.startsWith("contacts/upload/") ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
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
