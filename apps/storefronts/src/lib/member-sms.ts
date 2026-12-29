/* The distributor's SMS Marketing calls to Django (ClickUp z8uq9mn1rd; backend BE-2, ClickUp z8uq9mn1r8, branch feat/z8uq9mn1qg-distributor-sms;
   the route contract is apps/inquiries/api_member_sms.py there). The browser never calls Django: the page scripts
   (public/assets/sante/js/sms-*.js, ported from the dash) call this storefront's own proxy, /dashboard/sms/api/<rest>, in the dash's own
   paths and shapes, and the proxy turns each call into the contract's. Every contract route is a POST to /storefront/v1/member/sms/<path>/
   with {host, token, visitor_ip?} and the route's own fields (an unknown key is a 422, so only the fields a route lists are sent). The member
   session travels as data; a missing secret, a timeout or an answer that is not JSON is "failed" (the same rules as src/lib/pack-api.ts).

   The proxy is an allow-list: planOf() answers null for any browser call it does not know, and nothing reaches Django. An id in a path is one of
   Django's own ids and nothing else. Gates (the contract): 404 when the switch is off or the host is not served, 401 for the session, 403 for a
   member of the "member" type, 404 for another owner's ids. The browser sees a 403 as a 404 (this page is not available to that member); a 404
   makes the screens say "not available". There is no continue, comments or live stream for a distributor. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

const ID = "[A-Za-z0-9_-]{1,64}";
const id = (path: string): RegExp => new RegExp(`^${path.replace(":id", ID)}$`);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** One browser call, turned into a contract call. `adapt` turns the contract's answer into the shape the ported script reads. */
export type Plan = { path: string; payload: Obj; adapt: (body: unknown) => unknown };
const same = (b: unknown): unknown => b;

/** A text search for the conversations list: the contract takes 2 to 80 characters; shorter or longer is left out. */
const searchOf = (q: string | undefined): string | undefined => {
  const t = (q ?? "").replace(/\s+/g, " ").trim();
  return t.length >= 2 && t.length <= 80 ? t : undefined;
};
/** A template body: only shortcut and message, an empty string kept so the server names the field. */
const tpl = (b: Obj): Obj => Object.fromEntries(Object.entries(b).filter(([k, v]) => (k === "shortcut" || k === "message") && typeof v === "string"));
const keep = (o: Obj): Obj => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ""));
const whole = (v: string | undefined): number | undefined => (v !== undefined && /^\d{1,3}$/.test(v) ? Number(v) : undefined);
const today = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/* The status of the contract, as the dash screens read their own status answers. */
const channels = (b: unknown): unknown => ({ sms_available: obj(b).available === true, sms_enabled: obj(b).available === true });
const unread = (b: unknown): unknown => ({ count: today(obj(b).unread_total) });
const smsStatus = (b: unknown): unknown => ({ ...obj(b), enabled: obj(b).available === true, incoming_ready: obj(b).incoming_ready === true });
const bulkStatus = (b: unknown): unknown => ({ ...obj(b), daily_limit: typeof obj(obj(b).you).daily_limit === "number" ? obj(obj(b).you).daily_limit : null }); // null: no cap on an own phone
const conversations = (b: unknown): unknown => {
  const o = obj(b);
  return { items: list(o.items), stored_next_cursor: o.next_cursor ?? null, unread_total: today(o.unread_total) };
};
const thread = same; // the contract's thread has no channel or status: the screens read the channel from the sm_ ref
const groupsList = (b: unknown): unknown => ({ results: list(obj(b).groups) });

/** The distributor's own phone (ClickUp z8uq9mqqqe; backend apps/inquiries/api_member_sms.py, mirroring apps/members/api_owner_gateway.py). The ONE place the
    status answer's fields are read: server_address; device (null or { name, enabled, forwards_incoming, last_poll_at, app_version, battery, charging, connection });
    step_up { channel ("email", "sms" or ""), masked_destination }. The browser gets this fixed shape, and never anything else (a token is never in a status). */
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const gatewayRead = (b: unknown): unknown => {
  const o = obj(b), d = obj(o.device), s = obj(o.step_up), has = o.device !== null && typeof o.device === "object" && !Array.isArray(o.device);
  return {
    server_address: str(o.server_address),
    device: has
      ? {
          name: str(d.name),
          connection: str(d.connection),
          last_poll_at: str(d.last_poll_at),
          battery: typeof d.battery === "number" && Number.isFinite(d.battery) ? d.battery : null,
          charging: d.charging === true,
          app_version: str(d.app_version),
          enabled: d.enabled !== false,
          forwards_incoming: d.forwards_incoming === true,
        }
      : null,
    step_up: { channel: s.channel === "email" || s.channel === "sms" ? s.channel : "", masked_destination: str(s.masked_destination) },
  };
};
/** The step-up send's answer: { channel, masked_destination, resend_after_seconds, no_code_needed, sent }; nothing else reaches the browser. */
const stepUpRead = (b: unknown): unknown => {
  const o = obj(b), wait = o.resend_after_seconds;
  return {
    channel: o.channel === "email" || o.channel === "sms" ? o.channel : "",
    masked_destination: str(o.masked_destination),
    resend_after_seconds: typeof wait === "number" && Number.isFinite(wait) && wait > 0 ? Math.min(Math.floor(wait), 3600) : 0,
    no_code_needed: o.no_code_needed === true,
    sent: o.sent === true,
  };
};

/** The contract call for a browser call, or null when the allow-list does not have it. `segments` are the path after /dashboard/sms/api/. */
export function planOf(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  if (segments.length === 0 || segments.length > 8) return null;
  const rest = segments.join("/");
  const b = obj(body);
  const m = (re: RegExp): RegExpExecArray | null => re.exec(rest);
  const to = (path: string, payload: Obj = {}, adapt: (b: unknown) => unknown = same): Plan => ({ path, payload, adapt });
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH", DELETE = method === "DELETE";
  let x: RegExpExecArray | null;

  // the Inbox
  if (GET && rest === "inquiries/channels") return to("status", {}, channels);
  if (GET && rest === "inquiries/unread") return to("status", {}, unread);
  if (GET && rest === "inquiries/sms/status") return to("status", {}, smsStatus);
  if (GET && rest === "inquiries/conversations") {
    return to("conversations", keep({ q: searchOf(query.q), unread: query.unread === "1" || query.unread === "0" ? query.unread : undefined, cursor: query.stored_cursor }), conversations);
  }
  if (GET && (x = m(id("inquiries/conversations/:id")))) return to(`conversations/${segments[2]}`, {}, thread);
  if (POST && (x = m(new RegExp(`^inquiries/conversations/${ID}/(reply|read)$`)))) return to(`conversations/${segments[2]}/${segments[3]}`, segments[3] === "reply" ? b : {});
  if (POST && (x = m(new RegExp(`^inquiries/conversations/${ID}/(close|reopen)$`)))) return to(`conversations/${segments[2]}/${segments[3]}`, {}); // FIX-2 F6.1
  if (POST && rest === "inquiries/sms/compose") return to("compose", b);
  // Quick reply templates (QUICK-REPLY-TEMPLATES, ClickUp z8uq9mtbu8): the distributor's own, private; the dash's GET/POST .../sms/templates/ and PATCH/DELETE .../sms/templates/{id}/
  if (GET && rest === "inquiries/sms/templates") return to("templates");
  if (POST && rest === "inquiries/sms/templates") return to("templates/add", tpl(b));
  if (PATCH && m(id("inquiries/sms/templates/:id"))) return to(`templates/${segments[3]}/update`, tpl(b));
  if (DELETE && m(id("inquiries/sms/templates/:id"))) return to(`templates/${segments[3]}/delete`);
  // Bulk SMS and Schedule SMS
  if (GET && rest === "inquiries/sms/bulk/status") return to("status", {}, bulkStatus);
  if (POST && /^inquiries\/sms\/bulk\/(audience|preview|test)$/.test(rest)) return to(`bulk/${segments[3]}`, b);
  if (GET && rest === "inquiries/sms/bulk/batches") return to("bulk/batches", keep({ cursor: query.cursor, limit: whole(query.limit) }));
  if (POST && rest === "inquiries/sms/bulk/batches") return to("bulk/batches/create", b);
  if (GET && m(id("inquiries/sms/bulk/batches/:id"))) return to(`bulk/batches/${segments[4]}`, keep({ cursor: query.cursor, limit: whole(query.limit) }));
  if (POST && m(id("inquiries/sms/bulk/batches/:id/stop"))) return to(`bulk/batches/${segments[4]}/stop`);
  if (GET && rest === "inquiries/sms/bulk/scheduled") return to("bulk/scheduled", keep({ cursor: query.cursor, limit: whole(query.limit) }));
  if (POST && rest === "inquiries/sms/bulk/scheduled") return to("bulk/scheduled/create", b);
  if (GET && m(id("inquiries/sms/bulk/scheduled/:id"))) return to(`bulk/scheduled/${segments[4]}`);
  if (PATCH && m(id("inquiries/sms/bulk/scheduled/:id"))) return to(`bulk/scheduled/${segments[4]}/update`, b);
  if (POST && m(id("inquiries/sms/bulk/scheduled/:id/cancel"))) return to(`bulk/scheduled/${segments[4]}/cancel`);
  // The distributor's own phone: status, pairing (the token comes back once), the step-up code, rotate and disable
  if (GET && rest === "sms/gateway") return to("gateway", {}, gatewayRead);
  if (POST && rest === "sms/gateway/register") return to("gateway/register", keep({ step_up_code: b.step_up_code }));
  if (POST && rest === "sms/gateway/step-up") return to("gateway/step-up", {}, stepUpRead); // no body: any extra key is a 422
  if (POST && rest === "sms/gateway/rotate") return to("gateway/rotate", keep({ step_up_code: b.step_up_code }));
  if (POST && rest === "sms/gateway/disable") return to("gateway/disable", keep({ step_up_code: b.step_up_code }));
  // Contacts and groups, and the two-step CSV upload
  // My Team is the store owner's screen with her own data (DIST-MY-TEAM-EXACT-COPY): every query the owner screen sends goes through
  if (GET && rest === "contacts/status") return to("contacts/status");
  if (GET && rest === "contacts") {
    const rank = /^(member|distributor|director|senior_director|executive_director|gold_ed|platinum_ed|diamond_ed)$/.test(query.rank ?? "") ? query.rank : undefined;
    const kind = /^(member|distributor|affiliate)$/.test(query.kind ?? "") ? query.kind : undefined;
    return to("contacts", keep({ q: query.q, group: query.group, cursor: query.cursor, limit: whole(query.limit), referrals: query.referrals === "1" || query.referrals === "true" ? true : undefined, kind, rank }));
  }
  if (POST && rest === "contacts") return to("contacts/create", b);
  if (GET && rest === "contacts/groups") return to("groups", {}, groupsList);
  if (POST && rest === "contacts/groups") return to("groups/create", b);
  if (PATCH && m(id("contacts/groups/:id"))) return to(`groups/${segments[2]}/update`, b);
  if (DELETE && m(id("contacts/groups/:id"))) return to(`groups/${segments[2]}/delete`);
  if (POST && /^contacts\/upload\/(check|save)$/.test(rest)) return to(`contacts/upload/${segments[2]}`, b);
  if (GET && m(new RegExp(`^contacts/${ID}/main-group$`)) && segments[1] !== "groups") return to(`contacts/${segments[1]}/main-group`);
  if (GET && m(id("contacts/:id")) && segments[1] !== "groups" && segments[1] !== "status") return to(`contacts/${segments[1]}`);
  if (PATCH && m(id("contacts/:id")) && segments[1] !== "groups") return to(`contacts/${segments[1]}/update`, b);
  if (DELETE && m(id("contacts/:id")) && segments[1] !== "groups") return to(`contacts/${segments[1]}/delete`);
  return null;
}

/** The browser's query: plain keys with short values, at most 12. Anything else is dropped. */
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

export type SmsArgs = { host: string; token: string; visitor_ip?: string; plan: Plan };
export type SmsAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };

type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django for the browser. Never logs a token, a number or a text. A 403 reaches the browser as a 404: the page is not available to that member. */
export async function memberSms(a: SmsArgs, c: Calls & { env: Env }): Promise<SmsAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: sms call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const payload = { ...a.plan.payload, host: a.host, token: a.token, visitor_ip: a.visitor_ip || undefined }; // always the server's: JSON drops undefined, so a browser-sent one never goes on
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/sms/${a.plan.path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(a.plan.path.startsWith("contacts/upload/") ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { state: "failed" };
  }
  if (response.status === 204) return { state: "ok", status: 204, body: null }; // a quick reply delete: no body to read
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
  /* a refused contact delete keeps its 403 and the server's message (PROSPECT-CONTACT-OWNER-AND-DELETE) */
  if (response.status === 403 && !/^contacts\/[^/]+\/delete$/.test(a.plan.path)) return { state: "ok", status: 404, body: { error: { code: "not_found", message: "SMS Marketing is not available right now." } } };
  return { state: "ok", status: response.status, body: response.status === 200 || response.status === 201 ? a.plan.adapt(body) : body };
}
