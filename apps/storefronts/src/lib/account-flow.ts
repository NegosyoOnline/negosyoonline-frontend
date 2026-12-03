/* The member Account page, email verification and contact change over the storefront API (TWCinc negosyoonline_members
   site_views.account, verify_email, change_mobile, change_email). Same rules as dashboard-flow.ts: the member session is this
   server's cookie passed as data; a 401 clears it and goes to the store home; a rejected order locks the dashboard to Home;
   a 404 is the neutral page. A step's result is shown by the page itself (no redirect), as TWCinc renders it. */
import { MEMBER, clearCookie } from "./cookies.ts";
import { lockedHome, session, type Dash } from "./dashboard-flow.ts";
import { fetchPack } from "./django.ts";
import { htmlResponse } from "./html.ts";
import { membershipType } from "./django.ts";
import { redirect } from "./member.ts";
import {
  fetchMemberAvatar, memberAccount, memberAccountProfile, memberAltEmailRemove, memberAltEmailSend, memberAltEmailVerify, memberAvatarDelete,
  memberAvatarSave, memberChange, memberChangeAct, memberLegalAccept, memberVerifyEmail, memberVerifyEmailSend, memberVerifyEmailVerify,
  type ChangeField, type PackRefusal,
} from "./pack-api.ts";
import { readHomeAddress, saveHomeAddress, withZip, type Address } from "./shop-api.ts";
import { MSG_ADDRESS_LOCKED, MSG_ADDRESS_NOT_SAVED, MSG_CHECK_FIELDS } from "./shop-flow-text.ts";
import { neutralDocument, neutralNotFound } from "../views/neutral.ts";
import { termsHref } from "../views/sante/member-home.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import {
  ACCOUNT_PATH, ACCOUNT_SCRIPTS, ACCOUNT_STYLES, NO_STEP_ERRORS, PHOTO_MAX_BYTES, SAVED_NOTICES, accountContent, changeContent, changeDoneContent,
  changeDoneTitle, changeTitle, verifyEmailContent, type AccountOver, type StepErrors,
} from "../views/sante/pack-account.ts";
import type { Markup } from "./html.ts";

const TRY_AGAIN = "Please try again shortly.";
const SCRIPTS = ["js/pack-dashboard.js"];

const tryAgain = () => htmlResponse(neutralDocument(TRY_AGAIN), 503);
const args = (d: Dash) => ({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token });
const errorsOf = (r: PackRefusal): StepErrors => ({ error_message: r.message, error_code: r.code, field_errors: r.fields });
const statusOf = (r: PackRefusal): number => (r.status === 429 ? 429 : r.status === 400 || r.status === 409 || r.status === 422 ? 400 : 200);

function signedOut(d: Dash): Response {
  const response = redirect("/");
  clearCookie(response, d.call.request, MEMBER);
  return response;
}

function page(d: Dash, name: string, title: string, content: Markup, status = 200): Response {
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title, member: name, current: "account", content, scripts: SCRIPTS }), status);
}

type Gate = { name: string } | { response: Response };

/** The signed-in member of an Account page, or the answer that ends the request (sign-in, lock, neutral). */
async function gate(d: Dash): Promise<Gate> {
  const s = await session(d);
  if ("response" in s) return { response: s.response };
  const locked = await lockedHome(d);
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
  const a = await memberAccount(args(d), d.calls);
  if (a.state !== "ok") return ended(d, a) ?? tryAgain();
  const agreement = await fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log);
  const saved = over.saved ?? new URL(d.call.request.url).searchParams.get("saved") ?? "";
  const full: AccountOver = { ...over, saved: Object.hasOwn(SAVED_NOTICES, saved) && !over.open && !over.error ? saved : "" };
  const id = agreement?.agreement?.id;
  const content = accountContent(a, { termsHref: termsHref(id), termsVersion: typeof id === "number" ? id : null, membershipType: d.member ? membershipType(d.member) : undefined, over: full });
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title: "Account Settings", member: g.name, current: "account", content, scripts: ACCOUNT_SCRIPTS, styles: ACCOUNT_STYLES }), status);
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The alternative email's refusals (apps/members/account_settings.py, otp.py, messaging.py), in words for the member. */
export const ALT_MESSAGES: Record<string, string> = {
  same_contact: "That is already one of your emails. Enter a different address.",
  contact_in_use: "That email is already used by another member.",
  wrong_code: "That code did not work. Please try again.",
  code_expired: "This code has expired. Send a new one.",
  code_burned: "Too many wrong codes. Send a new one.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  mail_failed: "We could not send the email. Please try again shortly.",
};
const ALT_ON_EMAIL = new Set(["same_contact", "contact_in_use"]);
const ALT_ON_CODE = new Set(["wrong_code", "code_expired", "code_burned"]);

/** A refused alternative-email step: the friendly message goes under the field it belongs to (address or code), anything else in the modal. */
function altRefused(d: Dash, r: { state: "unavailable" } | { state: "failed" } | PackRefusal, over: AccountOver): Promise<Response> | Response {
  const out = ended(d, r);
  if (out) return out;
  const f = r as PackRefusal;
  const text = ALT_MESSAGES[f.code];
  if (!text) return refused(d, r, over);
  const status = statusOf(f);
  if (ALT_ON_EMAIL.has(f.code)) return accountPage(d, { ...over, message: "", fields: { alt_email: text } }, status);
  if (ALT_ON_CODE.has(f.code)) return accountPage(d, { ...over, message: "", fields: { code: text } }, status);
  return accountPage(d, { ...over, message: text, fields: {} }, status);
}

/** The alternative email: send a code to the new address, verify it, or remove the address. */
export async function altEmailPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const action = text.action;
  const alt_email = (text.alt_email ?? "").trim();
  if (action === "remove") {
    const r = await memberAltEmailRemove(args(d), d.calls);
    return r.state === "ok" ? saved("alt_removed") : refused(d, r, { open: "alt", alt_step: "email" });
  }
  if (action === "send") {
    if (!EMAIL_RE.test(alt_email) || alt_email.length > 254) return accountPage(d, { open: "alt", alt_step: "email", posted: { alt_email }, fields: { alt_email: "Enter a valid email address." }, message: MSG_CHECK_FIELDS }, 400);
    const r = await memberAltEmailSend({ ...args(d), alt_email }, d.calls);
    if (r.state === "ok") return accountPage(d, { open: "alt", alt_step: "code", posted: { alt_email }, pending_masked: r.pending_masked, resend_in: r.resend_in });
    return altRefused(d, r, { open: "alt", alt_step: "email", posted: { alt_email } });
  }
  if (action === "verify") {
    const code = (text.code ?? "").trim();
    const again: AccountOver = { open: "alt", alt_step: "code", posted: { alt_email }, pending_masked: text.pending_masked ?? "" };
    if (!/^\d{6}$/.test(code)) return accountPage(d, { ...again, fields: { code: "Enter the 6-digit code we sent you." } }, 400);
    const r = await memberAltEmailVerify({ ...args(d), code }, d.calls);
    return r.state === "ok" ? saved("alt") : altRefused(d, r, again);
  }
  return neutralNotFound();
}

export const LEGAL_STALE = "This agreement was updated. Read it again, then accept.";

export async function legalPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const document = text.document;
  const version = (text.version ?? "").trim();
  if ((document !== "terms" && document !== "privacy") || !version || version.length > 40) return neutralNotFound();
  const r = await memberLegalAccept({ ...args(d), document, version }, d.calls);
  if (r.state === "ok") return saved("legal");
  // version_mismatch: the page is built again from the backend's answer, so the modal now carries the current version to accept.
  if (r.state === "refused" && r.code === "version_mismatch") return accountPage(d, { open: "agreements", message: LEGAL_STALE }, 409);
  return refused(d, r, { open: "agreements" });
}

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

export async function avatarPost(d: Dash, form: FormData): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (form.get("action") === "delete") {
    const r = await memberAvatarDelete(args(d), d.calls);
    return r.state === "ok" ? saved("photo_removed") : refused(d, r, { error: "We could not remove your photo. Please try again." });
  }
  const image = form.get("image");
  if (!(image instanceof File) || image.size === 0) return accountPage(d, { error: PHOTO_MESSAGES.invalid_image }, 400);
  if (!PHOTO_TYPES.has(image.type)) return accountPage(d, { error: PHOTO_MESSAGES.invalid_image_type }, 400);
  if (image.size > PHOTO_MAX_BYTES) return accountPage(d, { error: PHOTO_MESSAGES.image_too_large }, 400);
  const r = await memberAvatarSave({ ...args(d), image }, d.calls);
  if (r.state === "ok") return saved("photo");
  const out = ended(d, r);
  if (out) return out;
  const f = r as PackRefusal;
  const status = f.code === "rate_limited" ? 429 : f.code === "store_unavailable" ? 503 : 400;
  return accountPage(d, { error: PHOTO_MESSAGES[f.code] ?? PHOTO_MSG }, status);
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

export async function verifyEmailGet(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const v = await memberVerifyEmail(args(d), d.calls);
  if (v.state !== "ok") return ended(d, v) ?? tryAgain();
  return page(d, g.name, "Verify your email", verifyEmailContent(v, NO_STEP_ERRORS));
}

export async function verifyEmailPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const action = text.action;
  if (action !== "send" && action !== "verify") return neutralNotFound();
  const r = action === "send" ? await memberVerifyEmailSend(args(d), d.calls) : await memberVerifyEmailVerify({ ...args(d), code: (text.code ?? "").trim() }, d.calls);
  if (r.state === "ok") return page(d, g.name, "Verify your email", verifyEmailContent(r, NO_STEP_ERRORS));
  const out = ended(d, r);
  if (out) return out;
  // A refused step: the page of the step the member is on, with the refusal shown.
  const refusal = r as PackRefusal;
  const now = await memberVerifyEmail(args(d), d.calls);
  if (now.state !== "ok") return ended(d, now) ?? tryAgain();
  return page(d, g.name, "Verify your email", verifyEmailContent(now, errorsOf(refusal)), statusOf(refusal));
}

export async function changeGet(d: Dash, field: ChangeField): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const s = await memberChange(field, args(d), d.calls);
  if (s.state !== "ok") return ended(d, s) ?? tryAgain();
  return page(d, g.name, changeTitle(field), changeContent(s, NO_STEP_ERRORS));
}

const ACTIONS = new Set(["send_current", "verify_current", "send_replacement", "verify_replacement"]);

export async function changePost(d: Dash, field: ChangeField, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const action = text.action;
  if (!ACTIONS.has(action ?? "")) return neutralNotFound();
  const emptyCode = action?.startsWith("verify_") && !(text.code ?? "").trim();
  // An empty code is answered here, in words, instead of by the browser's own bubble or by nothing.
  const r = emptyCode ? null : await memberChangeAct(field, {
    ...args(d), action: action as "send_current", code: (text.code ?? "").trim(), new_value: (text.new_value ?? "").trim(),
  }, d.calls);
  let errors = emptyCode ? { error_message: "", error_code: "", field_errors: { code: "Enter the 6-digit code we sent you." } } : NO_STEP_ERRORS;
  let status = 200;
  let code = "";
  if (r && r.state === "ok" && r.changed) {
    // The contact was replaced and every session ended: this one's cookie goes, and the page is shown signed out.
    const done = htmlResponse(memberDocument(chrome(d.site, d.now, d.member), { title: changeDoneTitle(field), member: null, current: "account", content: changeDoneContent(field), scripts: [] }));
    clearCookie(done, d.call.request, MEMBER);
    return done;
  }
  if (r && r.state !== "ok") {
    const out = ended(d, r);
    if (out) return out;
    const refusal = r as PackRefusal;
    errors = errorsOf(refusal);
    status = statusOf(refusal);
    code = refusal.code;
  }
  const s = await memberChange(field, args(d), d.calls);
  if (s.state !== "ok") return ended(d, s) ?? tryAgain();
  return page(d, g.name, changeTitle(field), changeContent(s, errors, code), status);
}
