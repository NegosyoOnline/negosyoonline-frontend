/* The required "Confirm your email" step, /dashboard/confirm-email/ (ClickUp z8uq9mt8kh). Django decides whether the email is required (`required`),
   whether it may be changed (`can_change`) and what a change code is for (`pending_email`); this file reads that state, posts send and verify
   (member/email/send with an optional new_email, member/email/verify) and sends the member on to the page they were heading to.
   The page and its two posts are the only member pages the gate (session() in dashboard-flow.ts) lets through. */
import { awayLocation } from "./member-host.ts";
import { htmlResponse } from "./html.ts";
import { redirect } from "./member.ts";
import { memberEmail, memberEmailSend, memberEmailVerify, type PackRefusal } from "./pack-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { HOME_PATH, chrome } from "../views/sante/member.ts";
import { CONFIRM_EMAIL_PATH, confirmEmailDocument, type ConfirmEmailModel } from "../views/sante/confirm-email.ts";
import { session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";

/** Where the member was heading: only a plain /dashboard/ path, never the gate's own pages or the sign-in and sign-out. Anything else is the Home. */
export function safeNext(raw: string | null | undefined): string {
  const v = (raw ?? "").trim();
  if (!/^\/dashboard\/[A-Za-z0-9\-_/.]*$/.test(v) || v.includes("//") || v.includes("..") || v.length > 200) return "";
  if (v === HOME_PATH || /^\/dashboard\/(confirm-email|email|sign-in|sign-out)\//.test(v)) return "";
  return v;
}

/** The held member's redirect to the step, carrying where they were heading (a read of a page only; a post has nowhere to come back to). */
export function confirmEmailRedirect(request: Request): Response {
  const next = request.method === "GET" ? safeNext(new URL(request.url).pathname) : "";
  return redirect(awayLocation(request, next ? `${CONFIRM_EMAIL_PATH}?next=${encodeURIComponent(next)}` : CONFIRM_EMAIL_PATH));
}

type Over = { change?: boolean; next: string; error_message?: string; field_errors?: { code?: string; new_email?: string }; typed?: string; status?: number };

async function page(d: Dash, name: string, over: Over): Promise<Response> {
  const e = await memberEmail({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token }, d.calls);
  if (e.state === "unavailable") return neutralNotFound();
  if (e.state === "failed") return tryAgain();
  if (e.state === "refused") return e.status === 401 ? signedOut(d) : tryAgain();
  if (e.verified || !e.required) return redirect(over.next || HOME_PATH); // nothing to confirm: on to where they were heading
  const m: ConfirmEmailModel = {
    check: e, change: !!over.change && e.can_change, next: over.next, error_message: over.error_message ?? "", field_errors: over.field_errors ?? {}, typed: over.typed ?? "",
  };
  return htmlResponse(confirmEmailDocument(chrome(d.site, d.now, d.member), m, name), over.status ?? 200);
}

export async function confirmEmailGet(d: Dash): Promise<Response> {
  const s = await session(d, { emailGate: false });
  if ("response" in s) return s.response;
  const q = new URL(d.call.request.url).searchParams;
  return page(d, s.member.full_name, { next: safeNext(q.get("next")), change: q.get("change") === "1" });
}

/** POST /dashboard/email/send/ and /dashboard/email/verify/. Sent: back to the step (it shows the code boxes). Verified: on to the page they were heading to. A refusal shows on the step. */
export async function emailPost(d: Dash, kind: "send" | "verify", text: Record<string, string>): Promise<Response> {
  const s = await session(d, { emailGate: false });
  if ("response" in s) return s.response;
  const next = safeNext(text.next);
  const newEmail = kind === "send" ? (text.new_email ?? "").trim() : "";
  const a = { host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token };
  const r = kind === "send" ? await memberEmailSend({ ...a, ...(newEmail ? { new_email: newEmail } : {}) }, d.calls) : await memberEmailVerify({ ...a, code: (text.code ?? "").trim() }, d.calls);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.state === "refused") {
    if (r.status === 401) return signedOut(d);
    return refused(d, s.member.full_name, r, kind, next, newEmail);
  }
  if (r.verified) return redirect(next || `${HOME_PATH}?email=verified`);
  return redirect(`${CONFIRM_EMAIL_PATH}${next ? `?next=${encodeURIComponent(next)}` : ""}`);
}

function refused(d: Dash, name: string, r: PackRefusal, kind: "send" | "verify", next: string, typed: string): Promise<Response> {
  const field = kind === "verify" ? { code: r.fields.code } : { new_email: r.fields.new_email };
  const onField = !!(field.code || field.new_email);
  return page(d, name, {
    next, change: kind === "send" && !!typed, typed, error_message: r.message, field_errors: onField ? field : {}, status: r.status === 429 ? 429 : 200,
  });
}
