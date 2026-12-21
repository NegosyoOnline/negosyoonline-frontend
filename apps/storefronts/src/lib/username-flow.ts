/* The "Your final Santé username" step, /dashboard/username/ (ClickUp z8uq9mq7x3, USERNAME-FINAL-AT-ONBOARDING). Django decides who needs it (/me says
   username_step), what a username may be and whether it is taken; this file reads the current handle for the prefill, posts the confirmation
   (member/me/username/confirm) and moves on. A member who does not need the step goes to the dashboard. The store owner is never held here. */
import { appPromptFor } from "./app-prompt.ts";
import { needsUsernameStep, memberUsernameConfirm } from "./django.ts";
import { session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { htmlResponse } from "./html.ts";
import { redirect } from "./member.ts";
import { memberAccount } from "./pack-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { HOME_PATH, chrome } from "../views/sante/member.ts";
import { usernameDocument } from "../views/sante/username.ts";

const page = (d: Dash, name: string, value: string, error: string, status = 200): Response =>
  htmlResponse(usernameDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { value, error }, name), status);

export async function usernameGet(d: Dash): Promise<Response> {
  const s = await session(d, { affiliateOk: true });
  if ("response" in s) return s.response;
  if (!needsUsernameStep(s.member)) return redirect(HOME_PATH);
  const a = await memberAccount({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token }, d.calls);
  return page(d, s.member.full_name, a.state === "ok" ? a.referral_username : "", "");
}

export async function usernamePost(d: Dash, text: Record<string, string>): Promise<Response> {
  const s = await session(d, { affiliateOk: true });
  if ("response" in s) return s.response;
  if (!needsUsernameStep(s.member)) return redirect(HOME_PATH);
  const value = (text.username ?? "").trim();
  if (!value) return page(d, s.member.full_name, "", "Enter your username.", 400);
  const r = await memberUsernameConfirm({ host: d.call.host, token: d.call.member_token, username: value }, d.calls);
  if (r.state === "ok") return redirect(HOME_PATH);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.status === 401) return signedOut(d);
  if (r.status === 403) return redirect(HOME_PATH); // username_locked: already confirmed
  return page(d, s.member.full_name, value, r.fields.username || r.message || "Please try again shortly.", r.status === 429 ? 429 : 400);
}
