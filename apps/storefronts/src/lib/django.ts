/* The one place that calls Django. Every call goes to the storefront surface
   (/storefront/v1/, backend apps/storefront) with the server credential.

   Unknown fails closed: a site that is not served, any other status, a timeout, an answer
   of the wrong shape or a missing secret all give null, and the caller answers the neutral
   404. The reason goes to the server log, never with the secret or the URL.

   The contact call fails closed the same way: anything but a clear "sent", a clear list of
   field errors or the limit's own answer is "failed". Nothing a visitor typed, and not their address, is ever logged. */
import type { StorefrontEnv } from "./env.ts";

export type Site = {
  id: string;
  template: "sante";
  display_name: string;
  accent_color: string;
  facebook_url: string;
  instagram_url: string;
  tiktok_url: string;
  business: {
    registered_name: string;
    tin: string;
    dti_business_number: string;
    contact_email: string;
    contact_mobile: string;
    has_seal: boolean;
  };
  distributor: { name: string; mobile: string; has_photo: boolean };
  policy_links: { label: string; path: string }[];
  free_shipping_banner: boolean;
  /* The site's Meta Pixel ID, "" for none. The backend sends it only while its Meta switch is on; an older backend
     sends no key at all, which reads as "" (src/lib/django.ts fetchSite). */
  meta_pixel_id: string;
  /* The explicit custom hostname the backend serves this site on (the canonical apex, e.g. "shop.example"), "" for none. It is
     sent only when the request host IS that hostname; an older backend sends no key at all, which reads as "" (fetchSite). */
  custom_host: string;
  /* The store owner's Santé username ("" for none; an older backend sends no key). It only builds the Shop links (src/views/sante/partner-shop.ts). */
  owner_username: string;
  /* Sent (true) only for the one configured test store while its reviewer sign-in is on (z8uq9myu18): its signed-out store-inbox link goes to sign-in. No key anywhere else.
     Used by this server only; never put it in a page. A change shows within SITE_FRESH_MS (longer only while the API is down, LAST_GOOD_TTL_MS). */
  inbox_signin?: boolean;
  /* Not from the API: src/lib/site.ts sets it to true when this request is for the member host (STOREFRONT_MEMBER_HOST), the only place
     the installable app is offered (src/lib/pwa.ts, ClickUp z8uq9mte70). Absent everywhere else. */
  pwa?: boolean;
  /* Not from the API either: set with `pwa`, on the same request (the member host). The site served there is the member site, so the member pages take the TWC brand (src/views/twc/brand.ts). */
  member_site?: boolean;
};

export const SECRET_MIN_LENGTH = 32; // the backend's own rule: shorter counts as not set
const TIMEOUT_MS = 5000;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Log = (reason: string) => void;

const logReason: Log = (reason) => console.error(`storefront: site lookup failed: ${reason}`);
const logContact: Log = (reason) => console.error(`storefront: contact message not sent: ${reason}`);

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function has(value: Record<string, unknown>, strings: string[], booleans: string[]): boolean {
  return (
    strings.every((key) => typeof value[key] === "string") &&
    booleans.every((key) => typeof value[key] === "boolean")
  );
}

/** The shape check. `meta_pixel_id` may be absent (an older backend), but a key of the wrong type is a wrong shape. */
export function isSite(value: unknown): value is Omit<Site, "meta_pixel_id" | "custom_host" | "owner_username"> & { meta_pixel_id?: string; custom_host?: string; owner_username?: string } {
  return (
    record(value) &&
    value.template === "sante" &&
    (value.meta_pixel_id === undefined || typeof value.meta_pixel_id === "string") &&
    (value.custom_host === undefined || typeof value.custom_host === "string") &&
    (value.inbox_signin === undefined || typeof value.inbox_signin === "boolean") &&
    (value.owner_username === undefined || typeof value.owner_username === "string" || value.owner_username === null) &&
    has(
      value,
      ["id", "display_name", "accent_color", "facebook_url", "instagram_url", "tiktok_url"],
      ["free_shipping_banner"],
    ) &&
    record(value.business) &&
    has(
      value.business,
      ["registered_name", "tin", "dti_business_number", "contact_email", "contact_mobile"],
      ["has_seal"],
    ) &&
    record(value.distributor) &&
    has(value.distributor, ["name", "mobile"], ["has_photo"]) &&
    Array.isArray(value.policy_links) &&
    value.policy_links.every((link) => record(link) && has(link, ["label", "path"], []))
  );
}

export type SiteLookup = { site: Site } | { unavailable: true } | null;

const UNAVAILABLE = { unavailable: true } as const;
const UNAVAILABLE_STATUSES = [502, 503, 504];

/* Retry and last-good fallback (a transient edge blip must never show "Page not found"). One retry after RETRY_DELAY_MS on a
   network error, a timeout or any 5xx, inside an overall LOOKUP_BUDGET_MS; the retry is skipped when under RETRY_MIN_MS would remain. */
const RETRY_DELAY_MS = 250;
const LOOKUP_BUDGET_MS = 8000;
const RETRY_MIN_MS = 1000;
const LAST_GOOD_TTL_MS = 60_000;
/* MENU-INSTANT: a good answer is reused for this long without asking Django again (one page view makes several site lookups: the proxy, the route, the member-host check).
   A hold or a switch change on the site shows up within this long, which is accepted. Only a valid 200 site is reused; a 404, a failure or an unavailable answer never is. */
export const SITE_FRESH_MS = 30_000;
const LAST_GOOD_MAX = 500;

type LastGood = { site: Site; at: number };
/* Per host (the exact looked-up string), insertion-ordered so the oldest is dropped first. Only a valid 200 site is stored. */
const lastGood = new Map<string, LastGood>();

export type LookupClock = { now: () => number; sleep: (ms: number) => Promise<void> };
const realClock: LookupClock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

/** For tests: empty the last-good record. */
export function resetSiteLookupCache(): void {
  lastGood.clear();
}

function remember(host: string, site: Site, at: number): void {
  lastGood.delete(host);
  lastGood.set(host, { site, at });
  while (lastGood.size > LAST_GOOD_MAX) {
    const oldest = lastGood.keys().next().value;
    if (oldest === undefined) break;
    lastGood.delete(oldest);
  }
}

type Attempt =
  | { kind: "site"; site: Site }
  | { kind: "notserved" } // 404
  | { kind: "final" } // any other answer that is a final null (4xx, bad JSON, wrong shape)
  | { kind: "down"; result: SiteLookup }; // network error, timeout, 5xx: retryable

async function attemptLookup(
  host: string,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch,
  log: Log,
  timeoutMs: number,
): Promise<Attempt> {
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/site/?host=${encodeURIComponent(host)}`, {
      headers: { Authorization: `Bearer ${env.secret}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { kind: "down", result: UNAVAILABLE };
  }
  if (response.status === 404) return { kind: "notserved" }; // not served: the everyday answer, not logged
  if (response.status !== 200) {
    log(`the API answered ${response.status}`);
    if (response.status >= 500 && response.status <= 599) {
      return { kind: "down", result: UNAVAILABLE_STATUSES.includes(response.status) ? UNAVAILABLE : null };
    }
    return { kind: "final" };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log("the API answer was not JSON");
    return { kind: "final" };
  }
  if (!isSite(body)) {
    log("the API answer was not a Santé site");
    return { kind: "final" };
  }
  return { kind: "site", site: { ...body, meta_pixel_id: body.meta_pixel_id ?? "", custom_host: (body.custom_host ?? "").trim().toLowerCase(), owner_username: typeof body.owner_username === "string" ? body.owner_username.trim() : "" } };
}

/** Like fetchSite, but tells "the API is unavailable" (network error, timeout, 502/503/504: a rollout, say) apart from
    "not a served site" (null). Every other failure stays null, exactly as fetchSite always answered.
    A network error, timeout or 5xx is tried once more (see the constants above); if both attempts are unavailable, a last good
    answer for this exact host younger than 60 s is served. A 404 is null and drops that host's last-good entry. */
export async function fetchSiteLookup(
  host: string,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch = fetch,
  log: Log = logReason,
  clock: LookupClock = realClock,
): Promise<SiteLookup> {
  if (!host) return null;
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return null;
  }
  const started = clock.now();
  const fresh = lastGood.get(host);
  if (fresh && started - fresh.at >= 0 && started - fresh.at < SITE_FRESH_MS) return { site: fresh.site };
  let attempt = await attemptLookup(host, env, fetchImpl, log, TIMEOUT_MS);
  if (attempt.kind === "down") {
    const remaining = LOOKUP_BUDGET_MS - (clock.now() - started) - RETRY_DELAY_MS;
    if (remaining >= RETRY_MIN_MS) {
      await clock.sleep(RETRY_DELAY_MS);
      attempt = await attemptLookup(host, env, fetchImpl, log, Math.min(TIMEOUT_MS, remaining));
    }
  }
  switch (attempt.kind) {
    case "site":
      remember(host, attempt.site, clock.now());
      return { site: attempt.site };
    case "notserved":
      lastGood.delete(host);
      return null;
    case "final":
      return null;
    case "down": {
      const kept = lastGood.get(host);
      if (kept && clock.now() - kept.at < LAST_GOOD_TTL_MS) {
        log("served the last good answer");
        return { site: kept.site };
      }
      if (kept) lastGood.delete(host);
      return attempt.result;
    }
  }
}

/** The Santé site served at this host right now, or null (also null while the API is unavailable; see fetchSiteLookup). */
export async function fetchSite(
  host: string,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch = fetch,
  log: Log = logReason,
): Promise<Site | null> {
  const found = await fetchSiteLookup(host, env, fetchImpl, log);
  return found && "site" in found ? found.site : null;
}

const logProbe: Log = (reason) => console.error(`storefront: domain probe lookup failed: ${reason}`);

/** The public id of the site this hostname is being connected for (backend GET /storefront/v1/domain-probe/?host=), or null.
    Fails closed like fetchSite: 404 is the everyday "not a claim" answer (also what the backend gives while DOMAINS_ENABLED is off),
    anything else wrong gives null. Only the id string is taken from the answer; nothing else the backend sends is passed on. */
export async function fetchDomainProbe(
  host: string,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch = fetch,
  log: Log = logProbe,
): Promise<string | null> {
  if (!host) return null;
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return null;
  }
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/domain-probe/?host=${encodeURIComponent(host)}`, {
      headers: { Authorization: `Bearer ${env.secret}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return null;
  }
  if (response.status === 404) return null;
  if (response.status !== 200) {
    log(`the API answered ${response.status}`);
    return null;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log("the API answer was not JSON");
    return null;
  }
  if (!record(body) || typeof body.site !== "string" || !body.site || body.site.length > 64) {
    log("the API answer had no site id");
    return null;
  }
  return body.site;
}

export type ContactMessage = {
  host: string;
  visitor_ip: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  website: string; // the form's hidden field, passed on as posted: the API decides what it means
};

export type ContactFieldErrors = { name?: string; email?: string; subject?: string; message?: string };

export type ContactResult =
  | { state: "sent" }
  | { state: "invalid"; errors: ContactFieldErrors }
  | { state: "limited" } // too many messages from this visitor's address in the last hour
  | { state: "failed" };

const FAILED: ContactResult = { state: "failed" };
const QUIET = [404, 409]; // not served, no contact email: everyday answers, not logged

function fieldErrors(body: unknown): ContactFieldErrors {
  const fields = record(body) && record(body.error) && record(body.error.fields) ? body.error.fields : {};
  const errors: ContactFieldErrors = {};
  for (const key of ["name", "email", "subject", "message"] as const) {
    const list = fields[key];
    const first = Array.isArray(list) ? list[0] : undefined;
    if (typeof first === "string" && first) errors[key] = first;
  }
  return errors;
}

/** Hands a visitor's "Send a Message" form to Django, which emails it to the store. */
export async function sendContact(
  message: ContactMessage,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch = fetch,
  log: Log = logContact,
): Promise<ContactResult> {
  if (!message.host) return FAILED;
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return FAILED;
  }
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/contact/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.secret}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return FAILED;
  }
  if (response.status === 429) return { state: "limited" }; // an everyday answer too, not logged
  if (QUIET.includes(response.status)) return FAILED;
  if (response.status !== 200 && response.status !== 400) {
    log(`the API answered ${response.status}`);
    return FAILED;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log("the API answer was not JSON");
    return FAILED;
  }
  if (response.status === 200) {
    if (record(body) && body.status === "sent") return { state: "sent" };
    log("the API answer was not a sent message");
    return FAILED;
  }
  const errors = fieldErrors(body);
  if (Object.keys(errors).length === 0) {
    log("the API refused the form without naming a field");
    return FAILED;
  }
  return { state: "invalid", errors };
}

/* --- the member calls ------------------------------------------------------------------------
   Backend apps/members/api.py, under /storefront/v1/member/. The session token and the sign-in binding
   are passed as data: this server keeps them in its own cookies, Django only stores their SHA-256.
   Nothing a visitor typed, no code, token or contact, is ever logged. */

export type Member = {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  email_verified: boolean;
  mobile_verified: boolean;
  /** Absent in an older API answer: read it with membershipType(). */
  membership_type?: MembershipType;
  /** Absent in an older API answer: read it with canSmsMarketing(). */
  capabilities?: { sms_marketing?: boolean; store_owner?: boolean; legacy_distributor?: boolean; affiliate?: boolean };
  /** USERNAME-FINAL-AT-ONBOARDING: true for a claimed Legacy distributor who has not yet confirmed their final username; absent in an older answer (read as false). */
  username_step?: boolean;
  /** True when the member uploaded a profile photo; absent in an older API answer (read as false: the header shows initials). */
  has_avatar?: boolean;
  /** "" without a photo, else 12 hex characters that change on every upload: the photo's ?v= cache-buster. Absent in an older answer. */
  avatar_v?: string;
  /** SIGNIN-FORM-BEFORE-EMAIL (ClickUp z8uq9mt9yx): true while the member has a paid Membership Pack order whose Santé registration form is not done; absent in an older answer (read as false). */
  registration_required?: boolean;
  /** SANTE-APP-INSTALL-PROMPT (ClickUp z8uq9mwyub): true while this Santé member or distributor (not an affiliate, not the store owner) has not confirmed the Santé Mobile App; absent in an older API answer (read as false). */
  sante_app_prompt?: boolean;
  /** TWC-HOME-SCREEN-PROMPT (ClickUp z8uq9mwzz3): true while this dashboard member has not confirmed adding the TWC Dashboard to the Home Screen; false once confirmed; absent in an older API answer (no TWC popup, and the Santé popup is not held back). */
  twc_home_prompt?: boolean;
};

export type MembershipType = "member" | "distributor" | "affiliate";

/** The member's type; an answer without one (older backend) or with an unknown one is a plain member. */
export function membershipType(member: Pick<Member, "membership_type"> | null | undefined): MembershipType {
  return member?.membership_type === "distributor" ? "distributor" : member?.membership_type === "affiliate" ? "affiliate" : "member";
}

/** Whether this member is a legacy TWC affiliate (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP): the backend's capabilities.affiliate, or its membership_type. Affiliates keep sign-in, Account and their orders; the member-only pages answer them 403 affiliate_not_allowed. */
export function isAffiliate(member: Pick<Member, "capabilities" | "membership_type"> | null | undefined): boolean {
  return member?.capabilities?.affiliate === true || member?.membership_type === "affiliate";
}

/** Whether this member is held at the required Santé form (/dashboard/membership-form/) before the email step: the backend's registration_required, never for an affiliate. */
export function needsRegistrationForm(member: Pick<Member, "registration_required" | "capabilities" | "membership_type"> | null | undefined): boolean {
  return member?.registration_required === true && !isAffiliate(member);
}

/** Whether the install-the-app popup is for this member: only when the backend says so (`sante_app_prompt: true`); a missing or any other value is false. The backend decides the audience. */
export function wantsAppPrompt(member: Pick<Member, "sante_app_prompt"> | null | undefined): boolean {
  return member?.sante_app_prompt === true;
}

/** Whether the TWC Home Screen popup is for this member: only when the backend says so (`twc_home_prompt: true`); false or absent is no popup. */
export function wantsTwcHomePrompt(member: Pick<Member, "twc_home_prompt"> | null | undefined): boolean {
  return member?.twc_home_prompt === true;
}

/** Whether the member may use SMS Marketing; false unless the backend says so. The backend enforces it too. */
export function canSmsMarketing(member: Pick<Member, "capabilities"> | null | undefined): boolean {
  return member?.capabilities?.sms_marketing === true;
}

/** Whether this member is the owner of the store they are on (a verified owner link, S0 of the sales menus); false unless the backend says so. The backend enforces it too. */
export function isStoreOwner(member: Pick<Member, "capabilities"> | null | undefined): boolean {
  return member?.capabilities?.store_owner === true;
}

/** Whether the Legacy Distributor menu item is for this member: true only when the backend says so (the owner of the Santé Barley store); a missing field is false. The backend answers 404 to anyone else. */
export function canLegacyDistributor(member: Pick<Member, "capabilities"> | null | undefined): boolean {
  return member?.capabilities?.legacy_distributor === true;
}

/* `next` says what the page shows after a request: "code_sent" (missing means the same), "username" (an unclaimed legacy invite matched), "claimed" or "not_found" (LEGACY-CLAIM-VIA-SIGNIN). */
export type SignInAnswer = { step: string; message: string; offer_email: boolean; next?: string; sent_to?: string };
/** The first request's answer: the sign-in answer, or (no code step) a session token for this server's own cookie, never shown to the browser otherwise. */
export type SignInRequestAnswer = SignInAnswer & { token?: string };

/** What Django refused with: its status, error code and message, and the first message of each field. */
export type MemberRefusal = { state: "refused"; status: number; code: string; message: string; fields: Record<string, string> };

export type MemberResult<T> =
  | ({ state: "ok" } & T)
  | MemberRefusal
  | { state: "unavailable" } // 404: members are switched off, or the host is not a served site
  | { state: "failed" };

const logMember: Log = (reason) => console.error(`storefront: member call failed: ${reason}`);

export function isMember(value: unknown): value is Member {
  if (!record(value) || !has(value, ["id", "full_name", "email", "mobile"], ["email_verified", "mobile_verified"])) return false;
  /* The two newer keys may be absent (an older backend); a key of the wrong type is a wrong shape. */
  if ("membership_type" in value && typeof value.membership_type !== "string") return false;
  if ("username_step" in value && typeof value.username_step !== "boolean") return false;
  if ("has_avatar" in value && typeof value.has_avatar !== "boolean") return false;
  if ("avatar_v" in value && typeof value.avatar_v !== "string") return false;
  if ("registration_required" in value && typeof value.registration_required !== "boolean") return false;
  if ("capabilities" in value && !(record(value.capabilities)
    && (!("sms_marketing" in value.capabilities) || typeof value.capabilities.sms_marketing === "boolean")
    && (!("store_owner" in value.capabilities) || typeof value.capabilities.store_owner === "boolean")
    && (!("legacy_distributor" in value.capabilities) || typeof value.capabilities.legacy_distributor === "boolean")
    && (!("affiliate" in value.capabilities) || typeof value.capabilities.affiliate === "boolean"))) return false;
  return true;
}

function refusal(status: number, body: unknown): MemberRefusal {
  const error = record(body) && record(body.error) ? body.error : {};
  const fields: Record<string, string> = {};
  if (record(error.fields)) {
    for (const [key, list] of Object.entries(error.fields)) {
      if (Array.isArray(list) && typeof list[0] === "string") fields[key] = list[0];
    }
  }
  return {
    state: "refused",
    status,
    code: typeof error.code === "string" ? error.code : "",
    message: typeof error.message === "string" ? error.message : "",
    fields,
  };
}

async function memberPost<T>(
  path: string,
  payload: Record<string, string>,
  parse: (body: unknown) => T | null,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch,
  log: Log,
): Promise<MemberResult<T>> {
  const failed: MemberResult<T> = { state: "failed" };
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return failed;
  }
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/member/${path}/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.secret}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(MEMBER_TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return failed;
  }
  if (response.status === 404) return { state: "unavailable" }; // the everyday answer while the switch is off
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return failed;
  }
  if (response.status === 200) {
    const parsed = parse(body);
    if (parsed === null) {
      log("the API answer had the wrong shape");
      return failed;
    }
    return { state: "ok", ...parsed };
  }
  if ([400, 401, 403, 422, 429, 503].includes(response.status)) return refusal(response.status, body);
  log(`the API answered ${response.status}`);
  return failed;
}

// Django paces every sign-in step to at least 1.5 s, so the member calls wait longer than the site lookup.
const MEMBER_TIMEOUT_MS = 10000;

type Calls = { env: Pick<StorefrontEnv, "apiBase" | "secret">; fetchImpl?: Fetch; log?: Log };

function answer(body: unknown): SignInAnswer | null {
  return record(body) && has(body, ["step", "message"], ["offer_email"]) ? (body as SignInAnswer) : null;
}

type SignInStep = { host: string; visitor_ip: string; binding: string };

export function memberSignInRequest(args: SignInStep & { contact: string }, c: Calls) {
  const read = (body: unknown): SignInRequestAnswer | null =>
    record(body) && typeof body.token === "string" && body.token ? { step: "", message: "", offer_email: false, token: body.token } : answer(body);
  return memberPost("signin/request", args, read, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** The legacy claim's username step: the contact is the one the sign-in request stored (Django never takes it from the browser). `next` is "code_sent", or "username_mismatch", "claimed" or "no_email" (a message, nothing sent). */
export type SignInUsernameAnswer = { next: string; message: string; channel: string; sent_to: string };
export function memberSignInUsername(args: SignInStep & { username: string }, c: Calls) {
  return memberPost(
    "signin/username",
    args,
    (body): SignInUsernameAnswer | null => (record(body) && typeof body.message === "string"
      ? { next: typeof body.next === "string" ? body.next : "code_sent", message: body.message, channel: typeof body.channel === "string" ? body.channel : "", sent_to: typeof body.sent_to === "string" ? body.sent_to : "" }
      : null),
    c.env, c.fetchImpl ?? fetch, c.log ?? logMember,
  );
}

export function memberSignInResend(args: SignInStep, c: Calls) {
  return memberPost("signin/resend", args, answer, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

export function memberSignInAcceptEmail(args: SignInStep, c: Calls) {
  return memberPost("signin/accept-email", args, answer, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

export function memberSignInVerify(args: SignInStep & { code: string }, c: Calls) {
  return memberPost(
    "signin/verify",
    args,
    (body) => (record(body) && typeof body.token === "string" && body.token && isMember(body.member) ? { token: body.token, member: body.member } : null),
    c.env, c.fetchImpl ?? fetch, c.log ?? logMember,
  );
}

/* --- the distributor claim calls (BE-1, ClickUp z8uq9mn1r7): /storefront/v1/member/claim/{request,resend,verify,finish}/.
   Same binding and neutral refusals as sign-in. verify returns a one-time claim ticket (and, when the backend has them,
   the name on the invited row and an email to prefill); finish(ticket, full_name, email) returns {token, member} like
   signin/verify. A 404 means the claim switch (DISTRIBUTOR_CLAIM_ENABLED) is off. */

/** `username` is the prefill for the final-username step: "" when the backend has no usable one. `username_step` is false for an affiliate invite (no Santé account): no username step, finish sends none. */
export type ClaimVerified = { ticket: string; full_name: string; email: string; username: string; username_step: boolean; email_proof_required: boolean; email_verified: boolean };

/** The claim's own answer: `step` and `message` only. BE-1 sends no `offer_email` (that is sign-in's), so it is optional here. */
export type ClaimAnswer = { step: string; message: string; offer_email: boolean };
function claimAnswer(body: unknown): ClaimAnswer | null {
  return record(body) && has(body, ["step", "message"], []) && (body.offer_email === undefined || typeof body.offer_email === "boolean")
    ? { step: body.step as string, message: body.message as string, offer_email: body.offer_email === true }
    : null;
}


export function memberClaimResend(args: SignInStep, c: Calls) {
  return memberPost("claim/resend", args, claimAnswer, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

export function memberClaimVerify(args: SignInStep & { code: string }, c: Calls) {
  return memberPost(
    "claim/verify",
    args,
    (body): ClaimVerified | null => (record(body) && typeof body.ticket === "string" && body.ticket
      ? { ticket: body.ticket, full_name: typeof body.full_name === "string" ? body.full_name : "", email: typeof body.email === "string" ? body.email : "", username: typeof body.username === "string" ? body.username : "", username_step: body.username_step !== false, email_proof_required: body.email_proof_required === true, email_verified: body.email_verified === true }
      : null),
    c.env, c.fetchImpl ?? fetch, c.log ?? logMember,
  );
}

/** An overseas (not +63) mobile also proves an email (AFFILIATES-BATCH-1-ANSWERS): POST claim/email/send/ {ticket, email} -> {step: "email_code", message}. */
export function memberClaimEmailSend(args: SignInStep & { ticket: string; email: string }, c: Calls) {
  return memberPost("claim/email/send", args, claimAnswer, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** POST claim/email/verify/ {ticket, code} -> {status: "verified"}. */
export function memberClaimEmailVerify(args: SignInStep & { ticket: string; code: string }, c: Calls) {
  return memberPost("claim/email/verify", args, (body) => (record(body) && body.status === "verified" ? { status: "verified" as const } : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** `kept_type` is true when an affiliate invite was claimed by someone who already is a member or distributor: they kept their type. */
export function memberClaimFinish(args: SignInStep & { ticket: string; full_name: string; email: string; username: string }, c: Calls) {
  return memberPost(
    "claim/finish",
    args,
    (body) => (record(body) && typeof body.token === "string" && body.token && isMember(body.member) ? { token: body.token, member: body.member, kept_type: body.kept_type === true } : null),
    c.env, c.fetchImpl ?? fetch, c.log ?? logMember,
  );
}

/** Whether the claim page is switched on: POST claim/status answers {enabled: true} while DISTRIBUTOR_CLAIM_ENABLED is on and
    404 while it is off. It sends no code and counts toward no limit. Any other answer reads as off. */
export async function memberClaimAvailable(args: { host: string; visitor_ip: string }, c: Calls): Promise<boolean> {
  const r = await memberPost("claim/status", { host: args.host }, (body) => (record(body) && body.enabled === true ? { enabled: true } : null), c.env, c.fetchImpl ?? fetch, c.log ?? (() => {}));
  return r.state === "ok";
}

/** The member of this session. A refusal with status 401 means not signed in. */
export function memberMe(args: { host: string; token: string }, c: Calls) {
  return memberPost("me", args, (body) => (record(body) && isMember(body.member) ? { member: body.member } : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** Whether this member still has to confirm their final username (a claimed Legacy distributor, once): the member pages send them to /dashboard/username/. The store owner is never held. */
export function needsUsernameStep(member: Pick<Member, "username_step" | "capabilities"> | null | undefined): boolean {
  return member?.username_step === true && !isStoreOwner(member);
}

/** POST me/username/confirm/ {username} -> {username}; 400 fields.username (blank, malformed, taken), 403 username_locked once confirmed. */
export function memberUsernameConfirm(args: { host: string; token: string; username: string }, c: Calls) {
  return memberPost("me/username/confirm", args, (body) => (record(body) && typeof body.username === "string" ? { username: body.username } : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** The owner check (S0 of the sales menus): 200 {ok: true} only for the owner of this host's site; every other answer is the same 404 ("unavailable"). */
export function memberOwnerPing(args: { host: string; token: string }, c: Calls) {
  return memberPost("owner/ping", args, (body) => (record(body) && body.ok === true ? {} : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** POST sante-app/confirm/ {host, token} -> {member}: the member says they have the Santé Mobile App; the saved member comes back with sante_app_prompt false. 401 means not signed in. */
export function memberSanteAppConfirm(args: { host: string; token: string }, c: Calls) {
  return memberPost("sante-app/confirm", args, (body) => (record(body) && isMember(body.member) ? { member: body.member } : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** POST twc-home/confirm/ {host, token} -> {member}: the member says they added the TWC Dashboard to the Home Screen; the saved member comes back with twc_home_prompt false. 401 means not signed in. */
export function memberTwcHomeConfirm(args: { host: string; token: string }, c: Calls) {
  return memberPost("twc-home/confirm", args, (body) => (record(body) && isMember(body.member) ? { member: body.member } : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

export function memberSignOut(args: { host: string; token: string }, c: Calls) {
  return memberPost("signout", args, (body) => (record(body) && body.status === "signed_out" ? {} : null), c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/** "Text me the code". NOT LIVE: the member SMS slice (PK2b) has not merged, so this route's name and shape are
    this file's guess, and nothing calls it while TEXT_ME_ENABLED (src/views/sante/member.ts) is false. Check it
    against the merged backend before enabling. */
export function memberSignInText(args: SignInStep, c: Calls) {
  return memberPost("signin/text", args, answer, c.env, c.fetchImpl ?? fetch, c.log ?? logMember);
}

/* ---- the Membership Pack read (GET /storefront/v1/pack/, backend apps/sante/pack_api.py) ------------------- */

export type Pack = {
  price_centavos: number;
  currency: string;
  available: boolean;
  agreement: { id: number; label: string; effective_date: string } | null;
  payment_accounts: Record<string, unknown>[];
  /** The payment methods the site offers at checkout (its owner's switches AND set up). Absent in an older API answer:
      then transfer only, as before Xendit. */
  methods?: { direct: boolean; xendit: boolean };
  /** The packages on offer (Upgrade Sale, ClickUp z8uq9mnkrt). Inside the sale window: regular, sale_a and sale_b; after it, regular
      only. Absent in an older API answer: then the regular pack only, as before the sale. */
  packages?: PackPackage[];
  /** The Upgrade Sale window. `ends_at` is the server's end instant (ISO 8601). Absent in an older API answer: no sale. */
  sale?: { open: boolean; ends_at: string };
};

export type PackPackage = { code: string; item: string; price_centavos: number; retail_centavos: number | null };

/** The package codes the sale knows. `regular` is the Membership Pack at its own price. */
export const SALE_CODES = ["sale_a", "sale_b"] as const;
export type SaleCode = (typeof SALE_CODES)[number];

/** Whether the Upgrade Sale is open: the API says so and still lists both sale packages. An older API (no `sale`) is closed. */
export function saleOpen(pack: Pick<Pack, "packages" | "sale">): boolean {
  return pack.sale?.open === true && SALE_CODES.every((code) => pack.packages?.some((p) => p.code === code));
}

/** The two sale packages, in A, B order, or [] when the sale is not open. */
export function salePackages(pack: Pick<Pack, "packages" | "sale">): PackPackage[] {
  if (!saleOpen(pack)) return [];
  return SALE_CODES.map((code) => pack.packages?.find((p) => p.code === code)).filter((p): p is PackPackage => p !== undefined);
}

/** The sale package a code names while the sale is open; null for "regular", an unknown code, or a closed sale. */
export function salePackage(pack: Pick<Pack, "packages" | "sale">, code: string | null | undefined): PackPackage | null {
  return salePackages(pack).find((p) => p.code === code) ?? null;
}

function isPackage(value: unknown): value is PackPackage {
  return (
    record(value) &&
    typeof value.code === "string" &&
    typeof value.item === "string" &&
    typeof value.price_centavos === "number" && Number.isInteger(value.price_centavos) && value.price_centavos >= 0 &&
    (value.retail_centavos === null || (typeof value.retail_centavos === "number" && Number.isInteger(value.retail_centavos) && value.retail_centavos >= 0))
  );
}

/** The sale fields are additive: a malformed `packages` or `sale` reads as no sale (regular only), never as a bad pack. */
function withSale(body: Pack): Pack {
  const { packages, sale, ...rest } = body as Pack & { packages?: unknown; sale?: unknown };
  const good = Array.isArray(packages) && packages.every(isPackage) ? (packages as PackPackage[]) : null;
  const when = record(sale) && typeof sale.open === "boolean" && typeof sale.ends_at === "string" && !Number.isNaN(Date.parse(sale.ends_at))
    ? { open: sale.open, ends_at: sale.ends_at } : null;
  return good && when ? { ...rest, packages: good, sale: when } : rest;
}

/** The methods a pack offers, with the answer of an API that does not send them read as transfer only. */
export function packMethods(pack: Pick<Pack, "methods">): { direct: boolean; xendit: boolean } {
  return pack.methods ?? { direct: true, xendit: false };
}

function isPack(value: unknown): value is Pack {
  return (
    record(value) &&
    typeof value.price_centavos === "number" &&
    Number.isInteger(value.price_centavos) &&
    value.price_centavos >= 0 &&
    typeof value.currency === "string" &&
    typeof value.available === "boolean" &&
    (value.agreement === null || (record(value.agreement) && typeof value.agreement.id === "number" && has(value.agreement, ["label", "effective_date"], []))) &&
    Array.isArray(value.payment_accounts) &&
    value.payment_accounts.every(record) &&
    (value.methods === undefined || (record(value.methods) && typeof value.methods.direct === "boolean" && typeof value.methods.xendit === "boolean"))
  );
}

/** The pack as this site's buyers see it, or null: the pack is switched off, the host is not a served Santé site,
    or the API did not answer sensibly. Callers answer the neutral 404 for null (fails closed). */
export async function fetchPack(
  host: string,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch = fetch,
  log: Log = (reason) => console.error(`storefront: pack read failed: ${reason}`),
): Promise<Pack | null> {
  if (!host) return null;
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return null;
  }
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/pack/?host=${encodeURIComponent(host)}`, {
      headers: { Authorization: `Bearer ${env.secret}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return null;
  }
  if (response.status === 404) return null; // the pack is off, or not this site's: the everyday answer, not logged
  if (response.status !== 200) {
    log(`the API answered ${response.status}`);
    return null;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log("the API answer was not JSON");
    return null;
  }
  if (!isPack(body)) {
    log("the API answer was not a pack");
    return null;
  }
  return withSale(body);
}

/* ---- the website chat (POST /storefront/v1/chat/send/ and /chat/poll/, backend apps/inquiries/api_storefront.py) ------------
   Server to server only. The site comes from `host` alone. The visitor's secret is passed as data: this server keeps it in its own
   cookie, Django only stores its SHA-256. Nothing a visitor typed, no secret and no address is ever logged. */

export type ChatMessage = { id: number; text: string; at: string };

/** The chat's state for this visitor: "none" (no conversation), "open", "closed" or "paused". */
export type ChatAnswer = { state: "none" | "open" | "closed" | "paused"; visitor_secret: string; messages: ChatMessage[] };

export type ChatRefusal = { state: "refused"; status: number; code: string; message: string; fields: Record<string, string> };

export type ChatResult<T = ChatAnswer> =
  | { state: "ok"; chat: T }
  | ChatRefusal
  | { state: "unavailable" } // 404: chat is switched off, or the host is not a served site
  | { state: "failed" };

export type ChatSend = {
  host: string;
  visitor_ip: string;
  visitor_secret: string;
  name: string;
  email: string;
  text: string;
  website: string; // the widget's hidden field, passed on as posted: the API decides what it means
  opened_at: string | null;
  after_id: number;
  pack_visitor_ref?: string; // the Membership Pack visit ref, only when the widget sent a well-formed one
};

export type ChatPoll = { host: string; visitor_ip: string; visitor_secret: string; after_id: number };

/** The visitor's optional way to be reached: one mobile number or one email, checked and told apart by Django. */
export type ChatContact = { host: string; visitor_ip: string; visitor_secret: string; contact: string; pack_visitor_ref?: string };

/** Django's 200 for a saved contact. */
export type ChatContactSaved = { saved: true; kind: "email" | "mobile" } | { saved: false; kind: "" };

const logChat: Log = (reason) => console.error(`storefront: chat call failed: ${reason}`);
const CHAT_STATES = ["none", "open", "closed", "paused"];

function chatAnswer(body: unknown): ChatAnswer | null {
  if (!record(body) || typeof body.state !== "string" || !CHAT_STATES.includes(body.state)) return null;
  if (typeof body.visitor_secret !== "string" || !Array.isArray(body.messages)) return null;
  const messages: ChatMessage[] = [];
  for (const m of body.messages) {
    if (!record(m) || typeof m.id !== "number" || !Number.isInteger(m.id) || typeof m.text !== "string" || typeof m.at !== "string") return null;
    messages.push({ id: m.id, text: m.text, at: m.at });
  }
  return { state: body.state as ChatAnswer["state"], visitor_secret: body.visitor_secret, messages };
}

function contactAnswer(body: unknown): ChatContactSaved | null {
  if (!record(body)) return null;
  if (body.saved === false && body.kind === "") return { saved: false, kind: "" }; // chat is off or paused for the site: nothing was saved
  if (body.saved !== true || (body.kind !== "email" && body.kind !== "mobile")) return null;
  return { saved: true, kind: body.kind };
}

async function chatPost<T = ChatAnswer>(
  path: "send" | "poll" | "contact",
  payload: ChatSend | ChatPoll | ChatContact,
  env: Pick<StorefrontEnv, "apiBase" | "secret">,
  fetchImpl: Fetch,
  log: Log,
  parse: (body: unknown) => T | null = chatAnswer as unknown as (body: unknown) => T | null,
): Promise<ChatResult<T>> {
  const failed: ChatResult<T> = { state: "failed" };
  if (!payload.host) return failed;
  if (env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return failed;
  }
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/chat/${path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.secret}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return failed;
  }
  if (response.status === 404) return { state: "unavailable" }; // chat is off or the host is not served: the everyday answer, not logged
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return failed;
  }
  if (response.status === 200) {
    const parsed = parse(body);
    if (parsed === null) {
      log("the API answer had the wrong shape");
      return failed;
    }
    return { state: "ok", chat: parsed };
  }
  if ([409, 422, 429].includes(response.status)) return refusal(response.status, body);
  log(`the API answered ${response.status}`);
  return failed;
}

/** One visitor message. */
export function chatSend(payload: ChatSend, env: Pick<StorefrontEnv, "apiBase" | "secret">, fetchImpl: Fetch = fetch, log: Log = logChat) {
  return chatPost("send", payload, env, fetchImpl, log);
}

/** The owner's replies since `after_id`, and the conversation's state. */
export function chatPoll(payload: ChatPoll, env: Pick<StorefrontEnv, "apiBase" | "secret">, fetchImpl: Fetch = fetch, log: Log = logChat) {
  return chatPost("poll", payload, env, fetchImpl, log);
}

/** The visitor's contact for their conversation (POST /storefront/v1/chat/contact/). The contact is never logged. */
export function chatContact(payload: ChatContact, env: Pick<StorefrontEnv, "apiBase" | "secret">, fetchImpl: Fetch = fetch, log: Log = logChat) {
  return chatPost<ChatContactSaved>("contact", payload, env, fetchImpl, log, contactAnswer);
}
