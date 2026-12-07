/* The distributor claim page, /dashboard/claim/ (ClickUp z8uq9mn1rc): TWC username + mobile, a code by text, then the
   name and an email, and the person is signed in. Django decides every answer and its words (one neutral message for
   every no); this page shows them. While Django answers 404 (DISTRIBUTOR_CLAIM_ENABLED off) the page is the neutral
   not-found. The attempt's binding lives in the same 10-minute cookie as sign-in's; a good finish puts the session in
   this host's own cookie. Never cached, never indexed. */
import { CHECKOUT, MEMBER, MEMBER_MAX_AGE, MEMBER_PRE, MEMBER_PRE_MAX_AGE, clearCookie, newToken, setCookie } from "../../../lib/cookies.ts";
import {
  memberClaimAvailable, memberClaimEmailSend, memberClaimEmailVerify, memberClaimFinish, memberClaimRequest, memberClaimResend, memberClaimVerify, memberMe, type MemberRefusal,
} from "../../../lib/django.ts";
import { postedForm } from "../../../lib/form.ts";
import { htmlResponse } from "../../../lib/html.ts";
import { callFor, contactOf, forbidden, postIsSameOrigin, redirect } from "../../../lib/member.ts";
import { siteFor } from "../../../lib/site.ts";
import { neutralNotFound } from "../../../views/neutral.ts";
import { claimDocument, claimModel, type ClaimModel } from "../../../views/sante/claim.ts";
import { HOME_PATH, chrome } from "../../../views/sante/member.ts";

export const dynamic = "force-dynamic";

const COUNTDOWN = 60; // a code sent just now can be asked for again in a minute
const TRY_AGAIN = "Please try again shortly.";
const EXPIRED = "This code has expired. Request a new one.";

type SiteOf = NonNullable<Awaited<ReturnType<typeof siteFor>>>;
const page = (site: SiteOf, model: ClaimModel, status = 200): Response => htmlResponse(claimDocument(chrome(site), model), status);

const refused = (r: MemberRefusal, over: Partial<ClaimModel>): { model: ClaimModel; status: number } => {
  const fields: ClaimModel["field_errors"] = {};
  for (const k of ["username", "mobile", "code", "full_name", "email"] as const) if (r.fields[k]) fields[k] = r.fields[k];
  if (over.step === "username" && r.fields.username) { fields.final_username = r.fields.username; delete fields.username; } // finish's username error belongs to the username step
  return { model: claimModel({ ...over, error_code: r.code, error_message: r.message, field_errors: fields }), status: r.status === 429 ? 429 : 200 };
};

const failedModel = (over: Partial<ClaimModel>): ClaimModel => claimModel({ ...over, error_code: "unavailable", error_message: TRY_AGAIN });

export async function GET(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  const call = callFor(request);
  /* The claim switch read (it sends no code and counts toward no limit) does not depend on the session read: asked together; unused when the visitor is signed in. */
  const [me, available] = await Promise.all([
    memberMe({ host: call.host, token: call.member_token }, { env: call.env }),
    memberClaimAvailable({ host: call.host, visitor_ip: call.visitor_ip }, { env: call.env }),
  ]);
  if (me.state === "ok") return redirect(HOME_PATH);
  if (me.state === "unavailable" || me.state === "failed") return neutralNotFound();
  if (!available) return neutralNotFound();
  const response = page(site, claimModel());
  if (call.member_token) clearCookie(response, request, MEMBER);
  if (call.binding) clearCookie(response, request, MEMBER_PRE); // opening the page always starts at the first step
  return response;
}

export async function POST(request: Request): Promise<Response> {
  const site = await siteFor(request);
  if (!site) return neutralNotFound();
  if (!postIsSameOrigin(request)) return forbidden();
  const call = callFor(request);
  const posted = await postedForm(request);
  const action = posted.get("action") ?? "request";
  const base = { host: call.host, visitor_ip: call.visitor_ip };
  const c = { env: call.env };

  if (action === "restart") {
    const response = page(site, claimModel());
    clearCookie(response, request, MEMBER_PRE);
    return response;
  }

  if (action === "verify" || action === "finish" || action === "username" || action === "email_send" || action === "email_verify" || action === "email_change") {
    if (!call.binding) return page(site, claimModel({ step: "code", error_code: "code_expired", error_message: EXPIRED, field_errors: { code: EXPIRED } }));
    if (action === "verify") {
      const r = await memberClaimVerify({ ...base, binding: call.binding, code: posted.get("code") ?? "" }, c);
      if (r.state === "unavailable") return neutralNotFound();
      if (r.state === "failed") return page(site, failedModel({ step: "code" }));
      if (r.state === "refused") {
        const { model, status } = refused(r, { step: "code" });
        return page(site, model, status);
      }
      /* An overseas mobile (the backend says email_proof_required) proves an email first; a +63 mobile goes straight to the username as before. */
      const carried = { ticket: r.ticket, full_name: r.full_name, email: r.email, final_username: r.username, username_step: r.username_step };
      if (r.email_proof_required) return page(site, claimModel({ step: "email", ...carried, proof: "1" }));
      /* An affiliate invite has no username step (the backend says username_step false): straight to the name and email. */
      return page(site, claimModel({ step: r.username_step ? "username" : "finish", ...carried }));
    }
    const proof = posted.get("proof") === "verified" ? "verified" : posted.get("proof") === "1" ? "1" : "";
    const typed = { ticket: posted.get("ticket") ?? "", full_name: (posted.get("full_name") ?? "").trim(), email: (posted.get("email") ?? "").trim(), final_username: (posted.get("final_username") ?? "").trim(), username_step: posted.get("ustep") !== "0", proof } as const;
    if (action === "email_change") return page(site, claimModel({ step: "email", ...typed, proof: "1" }));
    if (action === "email_send") {
      const r = await memberClaimEmailSend({ ...base, binding: call.binding, ticket: typed.ticket, email: typed.email }, c);
      if (r.state === "unavailable") return neutralNotFound();
      if (r.state === "failed") return page(site, failedModel({ step: "email", ...typed, proof: "1" }));
      if (r.state === "refused") {
        const { model, status } = refused(r, { step: "email", ...typed, proof: "1" });
        return page(site, model, status);
      }
      return page(site, claimModel({ step: "email_code", ...typed, proof: "1", message: r.message, resend_in: COUNTDOWN }));
    }
    if (action === "email_verify") {
      const r = await memberClaimEmailVerify({ ...base, binding: call.binding, ticket: typed.ticket, code: posted.get("code") ?? "" }, c);
      if (r.state === "unavailable") return neutralNotFound();
      if (r.state === "failed") return page(site, failedModel({ step: "email_code", ...typed, proof: "1" }));
      if (r.state === "refused") {
        const { model, status } = refused(r, { step: "email_code", ...typed, proof: "1" });
        return page(site, model, status);
      }
      return page(site, claimModel({ step: typed.username_step ? "username" : "finish", ...typed, proof: "verified" }));
    }
    if (action === "username") {
      /* The username step only checks that something is there; the backend decides the rest (clean, taken) at finish and its answer comes back here. */
      if (!typed.final_username) return page(site, claimModel({ step: "username", ...typed, field_errors: { final_username: "Enter your username." } }));
      return page(site, claimModel({ step: "finish", ...typed }));
    }
    const r = await memberClaimFinish({ ...base, binding: call.binding, ticket: typed.ticket, full_name: typed.full_name, email: typed.email, username: typed.username_step ? typed.final_username : "" }, c);
    if (r.state === "unavailable") return neutralNotFound();
    if (r.state === "failed") return page(site, failedModel({ step: "finish", ...typed }));
    if (r.state === "refused") {
      const { model, status } = refused(r, { step: r.fields.username && typed.username_step ? "username" : "finish", ...typed });
      return page(site, model, status);
    }
    const response = redirect(r.kept_type ? `${HOME_PATH}?claimed=kept` : HOME_PATH);
    setCookie(response, request, MEMBER, r.token, MEMBER_MAX_AGE);
    clearCookie(response, request, MEMBER_PRE);
    clearCookie(response, request, CHECKOUT);
    return response;
  }

  if (action !== "request" && action !== "resend") return neutralNotFound();
  const binding = call.binding || newToken();
  const username = (posted.get("username") ?? "").trim();
  const mobileRaw = posted.get("mobile") ?? "";
  const withBinding = { ...base, binding };
  const result = action === "request"
    ? await memberClaimRequest({ ...withBinding, username, mobile: contactOf(mobileRaw) }, c)
    : await memberClaimResend(withBinding, c);
  if (result.state === "unavailable") return neutralNotFound();
  const step = action === "request" ? "details" : "code";
  let response: Response;
  if (result.state === "ok") {
    response = page(site, claimModel({ step: "code", message: result.message, resend_in: COUNTDOWN }));
  } else if (result.state === "refused") {
    const { model, status } = refused(result, { step, username, mobile: mobileRaw });
    response = page(site, model, status);
  } else {
    response = page(site, failedModel({ step, username, mobile: mobileRaw }));
  }
  setCookie(response, request, MEMBER_PRE, binding, MEMBER_PRE_MAX_AGE);
  return response;
}

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
