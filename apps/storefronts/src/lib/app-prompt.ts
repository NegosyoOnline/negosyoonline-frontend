/* The install-the-app popup, the server side (ClickUp z8uq9mwyub, SANTE-APP-INSTALL-PROMPT).
   - appPromptFor(d): what a member page draws, only when Django's member read says `sante_app_prompt: true` (a missing field is false).
   - santeAppConfirmPost(d): "I already have the app": the browser posts to this site's own route, which calls Django's sante-app/confirm with the member
     session (the HttpOnly cookie, never in page script). Without a session nothing is called. */
import { createHmac } from "node:crypto";
import type { Dash } from "./dashboard-flow.ts";
import { memberSanteAppConfirm, wantsAppPrompt } from "./django.ts";
import { mobileAppsFor } from "./env.ts";
import { appLinks } from "../views/sante/app-links.ts";
import { installLinks, type AppPrompt } from "../views/sante/app-prompt.ts";
import { signedOutPath } from "./member-host.ts";
import { MEMBER, clearCookie } from "./cookies.ts";

/** A value that is new at every sign-in and can be read by page script without exposing the session: an HMAC (keyed with the server secret) of the session token.
    The X remembers this value; a new sign-in is a new token, so the popup comes back. It cannot be turned back into the token, and it is not the hash Django stores. */
export function promptSession(token: string, secret: string): string {
  return createHmac("sha256", secret).update(`sante-app-prompt|${token}`).digest("hex").slice(0, 24);
}

export function appPromptFor(d: Dash): AppPrompt | undefined {
  if (!wantsAppPrompt(d.member) || !d.call.member_token) return undefined;
  const ua = d.call.request.headers.get("user-agent") ?? "";
  const apps = appLinks(d.appUrl ?? mobileAppsFor(d.call.request));
  return { session: promptSession(d.call.member_token, d.call.env.secret), installs: installLinks(apps, ua) };
}

const json = (body: Record<string, unknown>, status = 200, from?: Response): Response => {
  const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" });
  for (const cookie of from?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
};

export async function santeAppConfirmPost(d: Dash): Promise<Response> {
  const signedOut = () => {
    const response = new Response(null);
    clearCookie(response, d.call.request, MEMBER);
    return json({ ok: false, signed_out: true, redirect: signedOutPath(d.call.request) }, 401, response);
  };
  if (!d.call.member_token) return json({ ok: false, signed_out: true, redirect: signedOutPath(d.call.request) }, 401);
  const r = await memberSanteAppConfirm({ host: d.call.host, token: d.call.member_token }, d.calls);
  if (r.state === "ok") return json({ ok: true });
  if (r.state === "refused" && r.status === 401) return signedOut();
  if (r.state === "unavailable") return json({ ok: false }, 404);
  if (r.state === "failed") return json({ ok: false }, 503);
  return json({ ok: false }, 400);
}
