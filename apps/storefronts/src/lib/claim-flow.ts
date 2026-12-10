/* The claim steps after the TWC username (code, email proof, final username, finish), now posted to the sign-in page, /dashboard/sign-in/, with the hidden
   field flow=claim (LEGACY-CLAIM-VIA-SIGNIN, ClickUp z8uq9mrr6p). Django decides every answer and its words (one neutral message for every no); this shows them.
   While Django answers 404 (DISTRIBUTOR_CLAIM_ENABLED off) the page is the neutral not-found. The attempt's binding lives in the same 10-minute cookie as sign-in's;
   a good finish puts the session in this host's own cookie. */
import { CHECKOUT, MEMBER, MEMBER_MAX_AGE, MEMBER_PRE, MEMBER_PRE_MAX_AGE, clearCookie, newToken, setCookie } from "./cookies.ts";
import {
  memberClaimEmailSend, memberClaimEmailVerify, memberClaimFinish, memberClaimResend, memberClaimVerify, type MemberRefusal,
} from "./django.ts";
import { htmlResponse } from "./html.ts";
import { callFor, redirect } from "./member.ts";
import { siteFor } from "./site.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { claimDocument, claimModel, type ClaimModel } from "../views/sante/claim.ts";
import { HOME_PATH, chrome } from "../views/sante/member.ts";

/** The actions a flow=claim post can carry. */
export const CLAIM_ACTIONS = ["verify", "resend", "username", "email_send", "email_verify", "email_change", "finish"];

const COUNTDOWN = 60; // a code sent just now can be asked for again in a minute
const TRY_AGAIN = "Please try again shortly.";
const EXPIRED = "This code has expired. Request a new one.";

export type SiteOf = NonNullable<Awaited<ReturnType<typeof siteFor>>>;
const page = (site: SiteOf, model: ClaimModel, status = 200): Response => htmlResponse(claimDocument(chrome(site), model), status);

const refused = (r: MemberRefusal, over: Partial<ClaimModel>): { model: ClaimModel; status: number } => {
  const fields: ClaimModel["field_errors"] = {};
  for (const k of ["username", "mobile", "code", "full_name", "email"] as const) if (r.fields[k]) fields[k] = r.fields[k];
  if (over.step === "username" && r.fields.username) { fields.final_username = r.fields.username; delete fields.username; } // finish's username error belongs to the username step
  return { model: claimModel({ ...over, error_code: r.code, error_message: r.message, field_errors: fields }), status: r.status === 429 ? 429 : 200 };
};

const failedModel = (over: Partial<ClaimModel>): ClaimModel => claimModel({ ...over, error_code: "unavailable", error_message: TRY_AGAIN });

export async function claimStep(request: Request, site: SiteOf, posted: URLSearchParams): Promise<Response> {
  const call = callFor(request);
  const action = posted.get("action") ?? "";
  const base = { host: call.host, visitor_ip: call.visitor_ip };
  const c = { env: call.env };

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
      /* A claim code that went to the invitation's email already proved it (email_verified): no email step. */
      if (r.email_verified) return page(site, claimModel({ step: r.username_step ? "username" : "finish", ...carried, proof: "verified" }));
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

  if (action !== "resend") return neutralNotFound();
  const binding = call.binding || newToken();
  const result = await memberClaimResend({ ...base, binding }, c);
  if (result.state === "unavailable") return neutralNotFound();
  let response: Response;
  if (result.state === "ok") {
    response = page(site, claimModel({ step: "code", message: result.message, resend_in: COUNTDOWN }));
  } else if (result.state === "refused") {
    const { model, status } = refused(result, { step: "code" });
    response = page(site, model, status);
  } else {
    response = page(site, failedModel({ step: "code" }));
  }
  setCookie(response, request, MEMBER_PRE, binding, MEMBER_PRE_MAX_AGE);
  return response;
}


