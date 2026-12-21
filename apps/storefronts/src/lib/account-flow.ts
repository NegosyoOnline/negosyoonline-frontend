/* The member Account page and its writes over the storefront API (TWCinc accounts/account_settings, account-settings.js).
   Same rules as dashboard-flow.ts: the member session is this server's cookie passed as data; a 401 clears it and goes to the
   store home; a rejected order locks the dashboard to Home; a 404 is the neutral page.
   Contact & Security (z8uq9mpqx9) is three in-page modals: the browser posts each step to contactPost, which answers JSON. */
import { appPromptFor } from "./app-prompt.ts";
import { MEMBER, clearCookie } from "./cookies.ts";
import { startGate, type Dash } from "./dashboard-flow.ts";
import { fetchPack } from "./django.ts";
import { htmlResponse } from "./html.ts";
import { membershipType } from "./django.ts";
import { signedOutPath } from "./member-host.ts";
import { redirect } from "./member.ts";
import {
  CONTACT_KINDS, CONTACT_STEPS, fetchMemberAvatar, memberAccount, memberAccountProfile, memberAccountSanteRef, memberAccountUsername, memberAvatarDelete, memberAvatarSave, memberContact,
  memberLegalAccept, type ContactKind, type ContactStep, type PackRefusal,
} from "./pack-api.ts";
import { readHomeAddress, saveHomeAddress, withZip, type Address } from "./address-api.ts";
import { MSG_ADDRESS_LOCKED, MSG_ADDRESS_NOT_SAVED, MSG_CHECK_FIELDS } from "./address-text.ts";
import { neutralDocument, neutralNotFound } from "../views/neutral.ts";
import { termsHref } from "../views/sante/member-home.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { ACCOUNT_PATH, ACCOUNT_SCRIPTS, ACCOUNT_STYLES, PHOTO_MAX_BYTES, SAVED_NOTICES, accountContent, type AccountOver } from "../views/sante/pack-account.ts";

const TRY_AGAIN = "Please try again shortly.";

const tryAgain = () => htmlResponse(neutralDocument(TRY_AGAIN), 503);
const args = (d: Dash) => ({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token });
const statusOf = (r: PackRefusal): number => (r.status === 429 ? 429 : r.status === 400 || r.status === 409 || r.status === 422 ? 400 : 200);

function signedOut(d: Dash): Response {
  const response = redirect(signedOutPath(d.call.request));
  clearCookie(response, d.call.request, MEMBER);
  return response;
}

type Gate = { name: string } | { response: Response };

/** The signed-in member of an Account page, or the answer that ends the request (sign-in, lock, neutral). */
async function gate(d: Dash): Promise<Gate> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate keeps Account; the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate0.session;
  if ("response" in s) return { response: s.response };
  const locked = await gate0.lock;
  if (locked) return { response: locked };
  return { name: s.member.full_name };
}

/** Whatever ends a step that did not work out (the account page and the steps share these). */
function ended(d: Dash, r: { state: "unavailable" } | { state: "failed" } | PackRefusal): Response | null {
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  return null;
}

/** The Account Settings page. `over` is what a post leaves on it (a modal left open, its errors, what was typed); a `?saved=` key is read from the address. */
export async function accountPage(d: Dash, over: AccountOver = {}, status = 200): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  /* The member's account and the terms version (the pack read) are independent reads: asked together; the pack answer is unused when the account read ends the request. */
  const [a, agreement] = await Promise.all([memberAccount(args(d), d.calls), fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log)]);
  if (a.state !== "ok") return ended(d, a) ?? tryAgain();
  const saved = over.saved ?? new URL(d.call.request.url).searchParams.get("saved") ?? "";
  const full: AccountOver = { ...over, saved: Object.hasOwn(SAVED_NOTICES, saved) && !over.open && !over.error ? saved : "" };
  const id = agreement?.agreement?.id;
  const content = accountContent(a, { termsHref: termsHref(id), termsVersion: typeof id === "number" ? id : null, membershipType: d.member ? membershipType(d.member) : undefined, over: full });
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title: "Account Settings", member: g.name, current: "account", content, scripts: ACCOUNT_SCRIPTS, styles: ACCOUNT_STYLES }), status);
}

const saved = (key: string): Response => redirect(`${ACCOUNT_PATH}?saved=${key}`);

/** A refused write: the account page again, with the modal it came from open and the refusal in it; a dead session or an absent route ends the request. */
function refused(d: Dash, r: { state: "unavailable" } | { state: "failed" } | PackRefusal, over: AccountOver): Promise<Response> | Response {
  const out = ended(d, r);
  if (out) return out;
  const f = r as PackRefusal;
  return accountPage(d, { ...over, message: f.message || over.message || TRY_AGAIN, fields: f.fields }, statusOf(f));
}

const BIRTH_MIN_YEAR = 1900;

/** "YYYY-MM-DD" from the three dropdowns, "" when none is chosen, or null when the date is partial or not a real day. */
export function birthDateOf(m: string, dd: string, y: string, now = new Date()): string | null {
  if (!m && !dd && !y) return "";
  if (!/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(dd) || !/^\d{4}$/.test(y)) return null;
  const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(dd)));
  if (t.getUTCFullYear() !== Number(y) || t.getUTCMonth() !== Number(m) - 1 || t.getUTCDate() !== Number(dd)) return null;
  if (Number(y) < BIRTH_MIN_YEAR || t.getTime() > now.getTime()) return null;
  return `${y}-${m.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

export async function profilePost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const full_name = (text.full_name ?? "").replace(/\s+/g, " ").trim();
  const gender = text.gender ?? "";
  const dob = birthDateOf(text.dob_month ?? "", text.dob_day ?? "", text.dob_year ?? "", d.now);
  const posted = { full_name, gender, dob_month: text.dob_month ?? "", dob_day: text.dob_day ?? "", dob_year: text.dob_year ?? "" };
  const fields: Record<string, string> = {};
  if (!full_name) fields.full_name = "Enter your full name.";
  else if (full_name.length > 120) fields.full_name = "Your name is too long.";
  if (!["", "male", "female", "unspecified"].includes(gender)) fields.gender = "Choose from the list.";
  if (dob === null) fields.birth_date = "Choose a full, real date of birth.";
  if (Object.keys(fields).length) return accountPage(d, { open: "profile", message: MSG_CHECK_FIELDS, fields, posted }, 400);
  const r = await memberAccountProfile({ ...args(d), full_name, gender, birth_date: dob || null }, d.calls);
  if (r.state === "ok") return saved("profile");
  return refused(d, r, { open: "profile", posted });
}

/** The address Edit modal: the checkout editor's save (the same route the Home address page posts to), then back to this page. */
export async function accountAddressPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const t = (k: string) => (text[k] ?? "").trim();
  const typed: Address = { line: t("line"), barangay: t("barangay"), city: t("city"), province: t("province"), zip: t("zip"), landmark: t("landmark") };
  const who = { host: d.call.host, visitor_ip: d.call.visitor_ip, member_token: d.call.member_token };
  const was = typed.zip ? null : await readHomeAddress(who, d.calls);
  const address = await withZip(typed, was && was.state === "ok" ? was.address : null, d.call, d.calls);
  const r = await saveHomeAddress({ ...who, address }, d.calls);
  if (r.state === "ok") return saved("address");
  const again = { open: "address" as const, posted: { ...address } as Record<string, string> };
  if (r.state === "unavailable" || r.state === "failed") return accountPage(d, { ...again, message: MSG_ADDRESS_NOT_SAVED }, 503);
  if (r.status === 401) return signedOut(d);
  if (r.code === "address_locked") return accountPage(d, { ...again, message: r.message || MSG_ADDRESS_LOCKED }, 423);
  return accountPage(d, { ...again, fields: r.fields, message: r.code === "invalid_address" ? MSG_CHECK_FIELDS : r.message || MSG_ADDRESS_NOT_SAVED }, r.status === 429 ? 429 : 400);
}

export const LEGAL_UNAVAILABLE = "The Membership Agreement is not ready to accept yet. It becomes available once you have an order.";
export const LEGAL_STALE = "This agreement was updated. Read it again, then accept.";

/** A call from this page's own script asks for JSON (a header only a script sets); a plain form post gets the redirect. */
const wantsJson = (d: Dash): boolean => d.call.request.headers.get("x-ac-fetch") === "1";

const json = (body: Record<string, unknown>, status = 200, from?: Response): Response => {
  const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" });
  for (const cookie of from?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
};

/** What a script call gets when the gate (no session, or a locked dashboard) answered with a redirect. */
function gateJson(g: Response): Response {
  const location = g.headers.get("location") ?? "/";
  return json({ ok: false, signed_out: true, redirect: location }, 401, g);
}

/** The Terms of Use / Privacy Policy Accept of a row. A form post redirects with a notice; the page's script (x-ac-fetch) gets JSON and flips the row in place. */
export async function legalPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const asJson = wantsJson(d);
  const g = await gate(d);
  if ("response" in g) return asJson ? gateJson(g.response) : g.response;
  const document = text.document;
  const version = (text.version ?? "").trim();
  if ((document !== "terms" && document !== "privacy" && document !== "membership_agreement") || !version || version.length > 40) return asJson ? json({ ok: false, code: "invalid_request" }, 404) : neutralNotFound();
  const r = await memberLegalAccept({ ...args(d), document, version }, d.calls);
  if (r.state === "ok") return asJson ? json({ ok: true, document }) : saved("legal");
  const unavailable = r.state === "refused" && r.code === "not_available";
  const stale = r.state === "refused" && !unavailable && (r.code === "version_mismatch" || r.status === 409);
  if (asJson) {
    if (r.state === "refused" && r.status === 401) return json({ ok: false, signed_out: true, redirect: "/" }, 401, signedOut(d));
    return json({ ok: false, code: stale ? "version_mismatch" : r.state === "refused" ? r.code : "unavailable", stale, message: stale ? LEGAL_STALE : unavailable ? LEGAL_UNAVAILABLE : TRY_AGAIN }, stale || unavailable ? 409 : r.state === "refused" ? statusOf(r) : 503);
  }
  // A stale version: the page is built again from the backend's answer, so the row now carries the current version to accept.
  if (stale) return accountPage(d, { error: LEGAL_STALE }, 409);
  if (unavailable) return accountPage(d, { error: LEGAL_UNAVAILABLE }, 409);
  return refused(d, r, { error: TRY_AGAIN });
}

/** The Settings row "Santé referral code" (SANTE-REF-PER-MEMBER). The page script posts here (x-ac-fetch) and gets JSON; Django decides what a code may be, and its message for the field is shown inline. */
export async function santeRefPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return gateJson(g.response);
  const value = (text.sante_ref_code ?? "").trim();
  if (value.length > 2000) return json({ ok: false, message: "That is too long to be a Santé code. Paste just the code, or the link." }, 400);
  const r = await memberAccountSanteRef({ ...args(d), sante_ref_code: value }, d.calls);
  if (r.state === "ok") return json({ ok: true, sante_ref_code: r.sante_ref_code });
  if (r.state === "unavailable") return json({ ok: false, message: TRY_AGAIN }, 404);
  if (r.state === "failed") return json({ ok: false, message: TRY_AGAIN }, 503);
  if (r.status === 401) return json({ ok: false, signed_out: true, redirect: "/" }, 401, signedOut(d));
  return json({ ok: false, message: r.fields.sante_ref_code || r.message || TRY_AGAIN }, r.status === 429 ? 429 : 400);
}

/** The Username row of Profile Details, only while it is blank (REFLINK-IS-USERNAME). A plain form post: saved goes back to the page with a notice; a refusal shows under the box. Once a username is set only the store owner changes it (403 username_locked). */
export async function usernamePost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const value = (text.referral_username ?? "").trim();
  const posted = { referral_username: value };
  if (!value) return accountPage(d, { username_error: "Enter a username.", posted }, 400);
  const r = await memberAccountUsername({ ...args(d), referral_username: value }, d.calls);
  if (r.state === "ok") return saved("username");
  const out = ended(d, r);
  if (out) return out;
  const f = r as PackRefusal;
  if (f.status === 403) return accountPage(d, { username_error: f.message || USERNAME_LOCKED }, 403);
  return accountPage(d, { username_error: f.fields.referral_username || f.message || TRY_AGAIN, posted }, f.status === 429 ? 429 : 400);
}
export const USERNAME_LOCKED = "To change your username, contact your store owner.";

/* ---- Contact & Security (z8uq9mpqx9) ---------------------------------------------------------------------------- */

/** The refusals of a contact step (BE CONTRACT-acct-contact-twc), in TWC's words; the backend's own message fills any gap. */
export const CONTACT_MESSAGES: Record<string, string> = {
  reauth_required: "Sign out and sign back in to continue.",
  current_proof_required: "Your security check has expired. Please confirm it's you again.",
  wrong_code: "That code did not work. Please try again.",
  code_expired: "This code has expired. Send a new one.",
  code_burned: "Too many wrong codes. Send a new one.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  mail_failed: "We could not send the email. Please try again shortly.",
  sms_unavailable: "We could not send the text. Please try again shortly.",
  sms_paused: "Texts are paused right now. Please try again shortly.",
};
const CONTACT_IN_USE: Record<ContactKind, string> = {
  mobile: "That mobile number is already used by another member.",
  email: "That email is already used by another member.",
  alt_email: "That email is already used by another member.",
};
const CONTACT_INVALID: Record<ContactKind, string> = { mobile: "Enter a valid Philippine mobile number.", email: "Enter a valid email address.", alt_email: "Enter a valid email address." };
const CODE_CODES = new Set(["wrong_code", "code_expired", "code_burned"]);

function contactRefusal(kind: ContactKind, r: PackRefusal): Response {
  const field = CODE_CODES.has(r.code) || r.fields.code ? "code" : r.fields.value || r.code === "contact_in_use" || r.code === "same_contact" || r.code === "invalid_request" ? "value" : "";
  const message = r.code === "contact_in_use" ? CONTACT_IN_USE[kind]
    : r.code === "same_contact" ? r.fields.value || r.message || CONTACT_MESSAGES.rate_limited
    : r.code === "invalid_request" ? r.fields.value || CONTACT_INVALID[kind]
    : r.code === "rate_limited" && r.retry_after ? r.message || CONTACT_MESSAGES.rate_limited
    : CONTACT_MESSAGES[r.code] || r.message || TRY_AGAIN;
  const body: Record<string, unknown> = { ok: false, code: r.code, message, field };
  if (r.retry_after) body.retry_after = r.retry_after;
  return json(body, r.status === 401 ? 401 : r.status);
}

/** One step of a contact change, for the page's script: POST /dashboard/account/contact/ with kind, step and the value or code. Answers JSON, never a page. */
export async function contactPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const kind = text.kind as ContactKind;
  const step = text.step as ContactStep;
  if (!CONTACT_KINDS.includes(kind) || !CONTACT_STEPS.includes(step)) return json({ ok: false, code: "not_found" }, 404);
  const g = await gate(d);
  if ("response" in g) return gateJson(g.response);
  const value = (text.value ?? "").trim();
  const code = (text.code ?? "").trim();
  if (step === "new/send" && (!value || value.length > 254)) return json({ ok: false, code: "invalid_request", message: CONTACT_INVALID[kind], field: "value" }, 400);
  if ((step === "gate/verify" || step === "new/verify") && !/^\d{6}$/.test(code)) return json({ ok: false, code: "wrong_code", message: "Enter the 6-digit code.", field: "code" }, 400);
  const r = await memberContact(kind, step, { ...args(d), ...(step === "new/send" ? { value } : {}), ...(step.endsWith("verify") ? { code } : {}) }, d.calls);
  if (r.state === "ok") {
    const { state: _state, ...answer } = r;
    void _state;
    return json({ ...answer, ok: true });
  }
  if (r.state === "unavailable") return json({ ok: false, code: "not_found", message: TRY_AGAIN }, 404);
  if (r.state === "failed") return json({ ok: false, code: "unavailable", message: TRY_AGAIN }, 503);
  if (r.status === 401) return json({ ok: false, signed_out: true, redirect: "/", code: r.code }, 401, signedOut(d));
  return contactRefusal(kind, r);
}

/** The retired step pages and the alternative-email post: a member who still has the old link lands on Account Settings. */
export const retiredStep = (): Response => redirect(ACCOUNT_PATH);

/** The photo's refusals (apps/members/account_settings.py, api_account.py), in words for the member. */
export const PHOTO_MESSAGES: Record<string, string> = {
  invalid_image: "We could not read that photo. Choose another one.",
  invalid_image_type: "Choose a JPEG, PNG or WebP photo.",
  image_too_large: "That photo is over 5 MB. Choose a smaller one.",
  store_unavailable: "We could not save your photo right now. Please try again shortly.",
  rate_limited: "You have changed your photo too many times. Please try again later.",
};
export const PHOTO_MSG = "We could not save that photo. Choose a JPEG, PNG or WebP of up to 5 MB.";
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** The photo post. A form post redirects (no-JS fallback); the page's crop script (x-ac-fetch) gets JSON, so the Edit profile modal and what is typed in it stay where they are. */
export async function avatarPost(d: Dash, form: FormData): Promise<Response> {
  const asJson = wantsJson(d) && form.get("action") !== "delete";
  const g = await gate(d);
  if ("response" in g) return asJson ? gateJson(g.response) : g.response;
  if (form.get("action") === "delete") {
    const r = await memberAvatarDelete(args(d), d.calls);
    return r.state === "ok" ? saved("photo_removed") : refused(d, r, { error: "We could not remove your photo. Please try again." });
  }
  const image = form.get("image");
  const invalid = (message: string): Promise<Response> | Response => (asJson ? json({ ok: false, message }, 400) : accountPage(d, { error: message }, 400));
  if (!(image instanceof File) || image.size === 0) return invalid(PHOTO_MESSAGES.invalid_image);
  if (!PHOTO_TYPES.has(image.type)) return invalid(PHOTO_MESSAGES.invalid_image_type);
  if (image.size > PHOTO_MAX_BYTES) return invalid(PHOTO_MESSAGES.image_too_large);
  const r = await memberAvatarSave({ ...args(d), image }, d.calls);
  if (r.state === "ok") return asJson ? json({ ok: true, has_avatar: true }) : saved("photo");
  if (asJson) {
    if (r.state === "refused" && r.status === 401) return json({ ok: false, signed_out: true, redirect: "/" }, 401, signedOut(d));
    if (r.state !== "refused") return json({ ok: false, message: TRY_AGAIN }, 503);
  }
  const out = ended(d, r);
  if (out) return out;
  const f = r as PackRefusal;
  const status = f.code === "rate_limited" ? 429 : f.code === "store_unavailable" ? 503 : 400;
  const message = PHOTO_MESSAGES[f.code] ?? PHOTO_MSG;
  return asJson ? json({ ok: false, code: f.code, message }, status) : accountPage(d, { error: message }, status);
}

/** The member's own photo, streamed on from this host to this member only; never cached, never a blob URL. */
export async function avatarGet(d: Dash): Promise<Response> {
  if (!d.call.member_token) return neutralNotFound();
  const file = await fetchMemberAvatar(args(d), d.calls);
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.contentType)) {
    await file?.body.cancel().catch(() => undefined);
    return neutralNotFound();
  }
  return new Response(file.body, {
    headers: { "Content-Type": file.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" },
  });
}
