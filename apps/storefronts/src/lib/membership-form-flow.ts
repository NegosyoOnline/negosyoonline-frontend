/* The required Santé form step, /dashboard/membership-form/ (ClickUp z8uq9mt9yx, SIGNIN-FORM-BEFORE-EMAIL). Django decides who is held (/me
   registration_required) and whether the form asks for a delivery address (the registration card's needs_address) and the terms tick
   (terms_required); this file reads the card, posts the details (member/registration/details) and sends the member on: to the Confirm your
   email step while their email is unverified, else the Home. The page and its post are the only member pages the form gate (session()
   in dashboard-flow.ts) lets through; the email gate does not hold them either, because the form comes first. */
import { appPromptFor } from "./app-prompt.ts";
import { needsRegistrationForm, fetchPack } from "./django.ts";
import { htmlResponse } from "./html.ts";
import { redirect } from "./member.ts";
import { santeUsername, memberPack, registrationDetails, type RegistrationCard } from "./pack-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { HOME_PATH, chrome } from "../views/sante/member.ts";
import { CONFIRM_EMAIL_PATH } from "../views/sante/confirm-email.ts";
import { NO_ERRORS, type PanelErrors, type TermsVersion } from "../views/sante/pack-member.ts";
import { membershipFormDocument } from "../views/sante/membership-form.ts";
import { addressOf, dobParts, session, signedOut, termsOf, tryAgain, type Dash } from "./dashboard-flow.ts";
import type { Member } from "./django.ts";

type Over = { errors?: PanelErrors; posted?: Record<string, string>; status?: number };

/** After the form: the Confirm your email step while the email is unverified, else the Home (the email gate itself stays the only judge of `required`). */
const onwards = (m: Member): Response => redirect(m.email_verified === false ? CONFIRM_EMAIL_PATH : HOME_PATH);

async function page(d: Dash, member: Member, over: Over): Promise<Response> {
  const a = { host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token };
  const p = await memberPack(a, d.calls);
  if (p.state === "unavailable") return neutralNotFound();
  if (p.state === "refused") return p.status === 401 ? signedOut(d) : tryAgain();
  if (p.state === "failed") return tryAgain();
  const reg: RegistrationCard | null = p.registration;
  /* Held by /me but no open form on the card: never a redirect to the Home (the gate would send the member straight back here); say try again. */
  if (!reg || !reg.details_form) return tryAgain();
  let terms: TermsVersion | null = null;
  if (reg.terms_required) {
    const agreement = await fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log);
    terms = { version: agreement?.agreement?.id ?? null };
  }
  return htmlResponse(membershipFormDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { reg, errors: over.errors ?? NO_ERRORS, posted: over.posted ?? {}, terms }, member.full_name), over.status ?? 200);
}

export async function membershipFormGet(d: Dash): Promise<Response> {
  const s = await session(d, { emailGate: false, formGate: false });
  if ("response" in s) return s.response;
  if (!needsRegistrationForm(s.member)) return onwards(s.member); // nothing to fill in: on to the email step or the Home
  return page(d, s.member, {});
}

/** POST /dashboard/membership-form/. Saved: on to the email step or the Home. A refusal re-renders the form with Django's own messages. */
export async function membershipFormPost(d: Dash, text: Record<string, string>): Promise<Response> {
  const s = await session(d, { emailGate: false, formGate: false });
  if ("response" in s) return s.response;
  if (!needsRegistrationForm(s.member)) return onwards(s.member);
  const r = await registrationDetails({
    host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token,
    date_of_birth: (text.date_of_birth ?? "").trim(), ...dobParts(text), desired_username: santeUsername(text.desired_username), alternate_username: santeUsername(text.alternate_username), ...termsOf(text), ...addressOf(text),
  }, d.calls);
  if (r.state === "ok") return onwards(s.member);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.status === 401) return signedOut(d);
  const posted = { ...text };
  if (r.code === "agreement_changed") delete posted.terms; // the terms moved on: the member agrees to the new version
  return page(d, s.member, { errors: { error_message: r.message, field_errors: r.fields }, posted, status: r.status === 429 ? 429 : 200 });
}
