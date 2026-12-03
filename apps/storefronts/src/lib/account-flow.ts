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
  return htmlResponse(memberDocument(chrome(d.site, d.now), { title, member: name, current: "account", content, scripts: SCRIPTS }), status);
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
  return htmlResponse(memberDocument(chrome(d.site, d.now), { title: "Account Settings", member: g.name, current: "account", content, scripts: ACCOUNT_SCRIPTS, styles: ACCOUNT_STYLES }), status);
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

/** The alternative email: send a code to the new address, verify it, or remove the address. */
export async function altEmailPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const action = text.action;
  const email = (text.email ?? "").trim();
  if (action === "remove") {
    const r = await memberAltEmailRemove(args(d), d.calls);
    return r.state === "ok" ? saved("alt_removed") : refused(d, r, { open: "alt", alt_step: "email" });
  }
  if (action === "send") {
    if (!EMAIL_RE.test(email) || email.length > 254) return accountPage(d, { open: "alt", alt_step: "email", posted: { email }, fields: { email: "Enter a valid email address." }, message: MSG_CHECK_FIELDS }, 400);
    const r = await memberAltEmailSend({ ...args(d), email }, d.calls);
    if (r.state === "ok") return accountPage(d, { open: "alt", alt_step: "code", posted: { email }, resend_in: r.resend_in });
    return refused(d, r, { open: "alt", alt_step: "email", posted: { email } });
  }
  if (action === "verify") {
    const code = (text.code ?? "").trim();
    const again: AccountOver = { open: "alt", alt_step: "code", posted: { email } };
    if (!/^\d{6}$/.test(code)) return accountPage(d, { ...again, fields: { code: "Enter the 6-digit code we sent you." } }, 400);
    const r = await memberAltEmailVerify({ ...args(d), code }, d.calls);
    return r.state === "ok" ? saved("alt") : refused(d, r, again);
  }
  return neutralNotFound();
}

export async function legalPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const document = text.document;
  const version = (text.version ?? "").trim();
  if ((document !== "terms" && document !== "privacy") || !version || version.length > 40) return neutralNotFound();
  const r = await memberLegalAccept({ ...args(d), document, version }, d.calls);
  return r.state === "ok" ? saved("legal") : refused(d, r, { open: "agreements" });
}

const PHOTO_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const PHOTO_MSG = "We could not save that photo. Choose a JPEG, PNG or WebP of up to 5 MB.";

export async function avatarPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (text.action === "delete") {
    const r = await memberAvatarDelete(args(d), d.calls);
    return r.state === "ok" ? saved("photo_removed") : refused(d, r, { error: "We could not remove your photo. Please try again." });
  }
  const data_url = (text.data_url ?? "").trim();
  // The photo is cropped and re-encoded by the browser to a small JPEG; the cap here is the 5 MB the page promises, as base64 (4/3 of the bytes).
  if (!PHOTO_DATA_URL.test(data_url) || data_url.length > Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 64) return accountPage(d, { error: PHOTO_MSG }, 400);
  const r = await memberAvatarSave({ ...args(d), data_url }, d.calls);
  return r.state === "ok" ? saved("photo") : refused(d, r, { error: PHOTO_MSG });
}

/** The member's own photo, sent on from this host to this member only; never cached. */
export async function avatarGet(d: Dash): Promise<Response> {
  if (!d.call.member_token) return neutralNotFound();
  const file = await fetchMemberAvatar(args(d), d.calls);
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.contentType)) return neutralNotFound();
  return new Response(file.bytes, {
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
    const done = htmlResponse(memberDocument(chrome(d.site, d.now), { title: changeDoneTitle(field), member: null, current: "account", content: changeDoneContent(field), scripts: [] }));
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
