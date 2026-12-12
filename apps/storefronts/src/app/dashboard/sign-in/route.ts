/* The member sign-in page, /dashboard/sign-in/, as TWCinc's Santé sign-in: a mobile number, then a one-time code.
   The answer is the same for a number that is not a member as for one that is (Django decides, this page shows
   its words). GET: a signed-in member goes to the dashboard; anyone else gets the number box, and an old code
   step is not resumed. POST: request, resend, email, verify or restart (and text, once PK2b merges).
   A good code puts the session in this host's own cookie (src/lib/cookies.ts); the sign-in attempt's binding
   lives in a second cookie for 10 minutes. Never cached, never indexed. */
import {
  CHECKOUT, MEMBER, MEMBER_MAX_AGE, MEMBER_PRE, MEMBER_PRE_MAX_AGE, clearCookie, newToken, setCookie,
} from "../../../lib/cookies.ts";
import {
  memberMe, memberSignInAcceptEmail, memberSignInRequest, memberSignInResend, memberSignInText, memberSignInUsername, memberSignInVerify,
  type MemberRefusal, type SignInAnswer,
} from "../../../lib/django.ts";
import { postedForm } from "../../../lib/form.ts";
import { htmlResponse } from "../../../lib/html.ts";
import { callFor, forbidden, maskEmail, postIsSameOrigin, redirect } from "../../../lib/member.ts";
import { countryIso, e164Of } from "../../../views/sante/countries.ts";
import { memberRedirect } from "../../../lib/member-host.ts";
import { siteFor } from "../../../lib/site.ts";
import { CLAIM_ACTIONS, claimStep } from "../../../lib/claim-flow.ts";
import { claimDocument, claimModel } from "../../../views/sante/claim.ts";
import { neutralNotFound } from "../../../views/neutral.ts";
import {
  HOME_PATH, TEXT_ME_ENABLED, EMAIL_HINT, chrome, nextKey, nextTarget, signInDocument, signInModel, type SignInModel,
} from "../../../views/sante/member.ts";

export const dynamic = "force-dynamic";

const COUNTDOWN = 60; // RESEND_SECONDS of TWCinc's otp.py: a code sent just now can be asked for again in a minute
const TRY_AGAIN = "Please try again shortly."; // TWCinc's own line for a service that is not answering
const EXPIRED = "This code has expired. Request a new one.";

type SiteOf = NonNullable<Awaited<ReturnType<typeof siteFor>>>;
const page = async (_request: Request, site: SiteOf, model: SignInModel, status = 200): Promise<Response> => htmlResponse(signInDocument(chrome(site), model), status);

/* LEGACY-CLAIM-VIA-SIGNIN: a legacy invite's claim code step is the claim code step, whose forms post back to this route with flow=claim (src/lib/claim-flow.ts). */
const claimCodePage = (site: SiteOf, message: string): Response => htmlResponse(claimDocument(chrome(site), claimModel({ step: "code", message, resend_in: COUNTDOWN })));

/** The refusal a person sees: TWCinc's _errors(exc) and _status(exc). */
function refused(r: MemberRefusal, over: Partial<SignInModel>): { model: SignInModel; status: number } {
  const smsDown = r.code === "sms_paused" || r.code === "sms_unavailable";
  const fieldErrors = { ...(r.fields.contact ? { contact: r.fields.contact } : {}), ...(r.fields.code ? { code: r.fields.code } : {}), ...(r.fields.username ? { username: r.fields.username } : {}) };
  return {
    model: signInModel({ ...over, error_code: r.code, error_message: r.message, field_errors: fieldErrors, hint: smsDown ? EMAIL_HINT : "" }),
    status: r.status === 429 ? 429 : 200,
  };
}

function failedModel(over: Partial<SignInModel>): SignInModel {
  return signInModel({ ...over, error_code: "unavailable", error_message: TRY_AGAIN });
}

/** One part of the date of birth: digits only, 1 to its largest value, else "". */
function dobPart(v: FormDataEntryValue | null, max: number): string {
  const s = typeof v === "string" ? v : "";
  return /^[0-9]{1,4}$/.test(s) && Number(s) >= 1 && Number(s) <= max ? String(Number(s)) : "";
}
/** "YYYY-MM-DD" when the three parts are all picked and form a real calendar date, else "". */
function birthDate(d: { month: string; day: string; year: string }): string {
  if (!d.month || !d.day || !d.year) return "";
  const y = Number(d.year), m = Number(d.month), day = Number(d.day), t = new Date(Date.UTC(y, m - 1, day));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== day) return "";
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export async function GET(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const moved = await memberRedirect(request, site);
  if (moved) return moved;
  const call = callFor(request);
  /* An empty token is asked about too: Django answers 404 while members are switched off and 401 otherwise. */
  const me = await memberMe({ host: call.host, token: call.member_token }, { env: call.env });
  if (me.state === "ok") return redirect(HOME_PATH);
  if (me.state === "unavailable" || me.state === "failed") return neutralNotFound();
  const key = nextKey(new URL(request.url).searchParams.get("next"));
  const response = await page(request, site, signInModel({ next: key }));
  if (call.member_token) clearCookie(response, request, MEMBER); // a session Django no longer knows
  if (call.binding) clearCookie(response, request, MEMBER_PRE); // opening the page always starts at the number box
  return response;
}

/* The masked address a code-step page carries from one post to the next: only a value shaped like one is taken back. */
const MASKED = /^[^\s@*]\*\*\*@[^\s@]{1,253}$/;
const sentTo = (posted: URLSearchParams | FormData): string => {
  const v = String(posted.get("sent_to") ?? "");
  return MASKED.test(v) ? v : "";
};
/* The delivery channel a code-step page carries: only the exact value "email" is taken back; the email fallback sets it and a wrong or expired code keeps it; a resend asks Django to try the typed number again (SMS first), so it clears it, as do a fresh request and "Text me instead". */
/* The address an answer names: only a masked one is taken; "" (a text send, a resend by SMS) clears it; an answer with no sent_to at all keeps what the page carried, and so does a first request for a typed email (carried is its own masked address). */
const answerSentTo = (answer: { sent_to?: string }, carried: string, first: boolean): string => (typeof answer.sent_to !== "string" ? carried : MASKED.test(answer.sent_to) ? answer.sent_to : first ? carried : "");
const sentVia = (posted: URLSearchParams | FormData, action: string): "" | "email" => (action === "email" || (action === "verify" && posted.get("sent_via") === "email") ? "email" : "");

export async function POST(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const moved = await memberRedirect(request, site);
  if (moved) return moved;
  if (!postIsSameOrigin(request)) return forbidden();
  const call = callFor(request);
  const posted = await postedForm(request);
  const key = nextKey(posted.get("next"));
  const action = posted.get("action") ?? "request";
  const carried = action === "request" ? maskEmail(posted.get("contact") ?? "") : sentTo(posted);
  const country = countryIso(posted.get("country"));
  /* A mobile is joined to its country's code here (E.164). */
  const contactValue = (raw: string): string => (raw.includes("@") ? raw.trim() : e164Of(country, raw));
  /* An overseas (not +63) mobile: Django emails its code, so the code step is an email send and stays one through resend and verify (the hidden "intl" field carries it). */
  const intl = action === "request" ? !(posted.get("contact") ?? "").includes("@") && !contactValue(posted.get("contact") ?? "").startsWith("+63") : posted.get("intl") === "1";
  const via = intl && action !== "request" ? "email" : sentVia(posted, action);
  const emailOk = posted.get("email_ok") === "1" && via === ""; // the email fallback of a PH code, carried from the page that offered it
  const base = { host: call.host, visitor_ip: call.visitor_ip };
  const c = { env: call.env };

  /* The claim steps after the TWC username step post here with flow=claim (the claim page is gone; /dashboard/claim/ only redirects here). */
  if (posted.get("flow") === "claim" && CLAIM_ACTIONS.includes(action)) return claimStep(request, site, posted);

  if (action === "restart") {
    const response = await page(request, site, signInModel({ next: key }));
    clearCookie(response, request, MEMBER_PRE);
    return response;
  }

  if (action === "verify") {
    /* The optional date of birth: kept for a re-render, and sent only when all three are picked and make a real date. */
    const dob = { month: dobPart(posted.get("dob_month"), 12), day: dobPart(posted.get("dob_day"), 31), year: dobPart(posted.get("dob_year"), 9999) };
    const birth = birthDate(dob);
    if (!call.binding) return page(request, site, signInModel({ step: "code", next: key, sent_to: carried, sent_via: via, email_after: emailOk, dob, error_code: "code_expired", error_message: EXPIRED, field_errors: { code: EXPIRED } }));
    const result = await memberSignInVerify({ ...base, binding: call.binding, code: posted.get("code") ?? "", ...(birth ? { birth_date: birth } : {}) }, c);
    if (result.state === "unavailable") return neutralNotFound();
    if (result.state === "failed") return page(request, site, failedModel({ step: "code", next: key, sent_to: carried, sent_via: via, email_after: emailOk, dob }));
    if (result.state === "refused") {
      const { model, status } = refused(result, { step: "code", next: key, sent_to: carried, sent_via: via, email_after: emailOk, dob });
      return page(request, site, model, status);
    }
    const response = redirect(nextTarget(key));
    setCookie(response, request, MEMBER, result.token, MEMBER_MAX_AGE);
    clearCookie(response, request, MEMBER_PRE);
    clearCookie(response, request, CHECKOUT);
    return response;
  }

  if (action === "username") {
    const typed = (posted.get("username") ?? "").trim();
    if (!call.binding) return page(request, site, signInModel({ step: "contact", next: key, error_code: "code_expired", error_message: EXPIRED, field_errors: { contact: EXPIRED } }));
    const result = await memberSignInUsername({ ...base, binding: call.binding, username: typed }, c);
    if (result.state === "unavailable") return neutralNotFound();
    if (result.state === "failed") return page(request, site, failedModel({ step: "username", next: key, username: typed }));
    if (result.state === "refused") {
      if (result.code === "code_expired") return page(request, site, signInModel({ step: "contact", next: key, error_code: result.code, error_message: result.message || EXPIRED, field_errors: { contact: result.message || EXPIRED } }));
      const { model, status } = refused(result, { step: "username", next: key, username: typed });
      return page(request, site, model, status);
    }
    if (result.next === "username_mismatch") return page(request, site, signInModel({ step: "username", next: key, username: typed, field_errors: { username: result.message } }));
    if (result.next === "no_email" || result.next === "claimed") return page(request, site, signInModel({ step: "username", next: key, username_state: result.next, error_message: result.message }));
    const response = claimCodePage(site, result.message);
    setCookie(response, request, MEMBER_PRE, call.binding, MEMBER_PRE_MAX_AGE);
    return response;
  }

  if (action === "text" && !TEXT_ME_ENABLED) return neutralNotFound();
  if (!["request", "resend", "email", "text"].includes(action)) return neutralNotFound();

  const binding = call.binding || newToken();
  const step = action === "request" ? "contact" : "code";
  const withBinding = { ...base, binding };
  let result;
  if (action === "request") result = await memberSignInRequest({ ...withBinding, contact: contactValue(posted.get("contact") ?? "") }, c);
  else if (action === "resend") result = await memberSignInResend(withBinding, c);
  else if (action === "text") result = await memberSignInText(withBinding, c);
  else result = await memberSignInAcceptEmail(withBinding, c);

  if (result.state === "unavailable") return neutralNotFound();
  let response: Response;
  if (result.state === "ok") {
    const answer: SignInAnswer = result;
    /* Nothing was sent: the overseas member with no email (and an invite with none) gets the Cyra message and link. */
    if (action === "request" && answer.next === "no_email") {
      response = await page(request, site, signInModel({ step: "contact", next: key, country, contact: posted.get("contact") ?? "", username_state: "no_email", error_message: answer.message }));
    } else if (action === "request" && (answer.next === "not_found" || answer.next === "claimed")) {
      /* Nothing was sent: the message sits under the box and the typed value stays. */
      response = await page(request, site, signInModel({ step: "contact", next: key, country, contact: posted.get("contact") ?? "", error_message: answer.message, field_errors: { contact: answer.message } }));
    } else if (action === "request" && answer.next === "username") {
      response = await page(request, site, signInModel({ step: "username", next: key, message: answer.message }));
    } else response = await page(request, site, signInModel({
      step: "code", next: key, message: answer.message, sent_to: action === "text" ? "" : answerSentTo(answer, carried, action === "request"), sent_via: intl && answer.next === "code_sent" ? "email" : via, intl: intl && (answer.next === "code_sent" || action !== "request"),
      /* A code sent (next code_sent) with an email on file (offer_email): the email choice waits out the countdown beside "Resend by SMS". Otherwise offer_email is the old offer, shown instead of the code boxes. A resend that sends nothing new keeps what the page carried. */
      offer_email: answer.offer_email && answer.next !== "code_sent",
      email_after: action === "email" ? false : (answer.offer_email && answer.next === "code_sent") || (action === "resend" && emailOk),
      sms_in: 0, email_in: COUNTDOWN,
    }));
  } else if (result.state === "refused") {
    const { model, status } = refused(result, { step, next: key, sent_to: carried, sent_via: via, email_after: step === "code" && emailOk, ...(step === "contact" ? { country, contact: posted.get("contact") ?? "" } : {}) });
    response = await page(request, site, model, status);
  } else {
    response = await page(request, site, failedModel({ step, next: key, email_after: step === "code" && emailOk, ...(step === "contact" ? { country, contact: posted.get("contact") ?? "" } : {}) }));
  }
  setCookie(response, request, MEMBER_PRE, binding, MEMBER_PRE_MAX_AGE);
  return response;
}

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
