/* The install-the-app popup, the server side (ClickUp z8uq9mwyub, SANTE-APP-INSTALL-PROMPT).
   - appPromptFor(d): what a member page draws, only when Django's member read says `sante_app_prompt: true` (a missing field is false).
   - twcHomeConfirmPost(d): the TWC Home Screen popup's confirm, same shape (ClickUp z8uq9mwzz3).
   - santeAppConfirmPost(d): "I already have the app": the browser posts to this site's own route, which calls Django's sante-app/confirm with the member
     session (the HttpOnly cookie, never in page script). Without a session nothing is called. */
import { createHmac } from "node:crypto";
import type { Dash } from "./dashboard-flow.ts";
import { memberSanteAppConfirm, memberTwcHomeConfirm, wantsAppPrompt, wantsTwcHomePrompt } from "./django.ts";
import { mobileAppsFor, twcHomeVideoEmbed, twcHomeVideoStream } from "./env.ts";
import { appLinks } from "../views/sante/app-links.ts";
import { installLinks, type AppPrompt } from "../views/sante/app-prompt.ts";
import { iosHint, TWC_HOME_HLS, type TwcStream } from "../views/sante/twc-home-prompt.ts";
import { asset } from "./assets.ts";
import { signedOutPath } from "./member-host.ts";
import { MEMBER, clearCookie } from "./cookies.ts";

/** A value that is new at every sign-in and can be read by page script without exposing the session: an HMAC (keyed with the server secret) of the session token.
    The X remembers this value; a new sign-in is a new token, so the popup comes back. It cannot be turned back into the token, and it is not the hash Django stores. */
export function promptSession(token: string, secret: string, scope = "sante-app-prompt"): string {
  return createHmac("sha256", secret).update(`${scope}|${token}`).digest("hex").slice(0, 24);
}

/** A phone: an iPhone or iPod, or an Android phone (its user agent says Mobile; an Android tablet does not). An iPad, an Android tablet and a computer are not (TWC-HOME-FIX-2). */
export function isPhone(userAgent: string): boolean {
  return /iPhone|iPod/i.test(userAgent) || (/Android/i.test(userAgent) && /Mobile/i.test(userAgent));
}

/** What a member page draws (TWC-HOME-SCREEN-PROMPT, z8uq9mwzz3, on top of SANTE-APP-INSTALL-PROMPT; TWC-HOME-FIX-2, Coach Ed 2026-12-21):
    - on a PHONE: the TWC Home Screen popup when the backend says `twc_home_prompt: true`; the Santé popup when it says `sante_app_prompt: true`, and only once the TWC one is
      confirmed (twc_home_prompt false) or the flag is absent (older backend);
    - on a TABLET or COMPUTER: no popup; one notice listing the items still open (TWC when twc_home_prompt, Santé when sante_app_prompt, each on its own flag). */
/** The how-to video as an HLS stream (our <video> + the self-hosted hls.js), or undefined when it is not configured: the Bunny embed then plays. */
function twcStream(): TwcStream | undefined {
  const s = twcHomeVideoStream();
  return s ? { ...s, hls: asset(TWC_HOME_HLS) } : undefined;
}

export function appPromptFor(d: Dash): AppPrompt | undefined {
  if (!d.call.member_token) return undefined;
  const ua = d.call.request.headers.get("user-agent") ?? "";
  const twcFlag = wantsTwcHomePrompt(d.member);
  const santeFlag = wantsAppPrompt(d.member);
  if (!twcFlag && !santeFlag) return undefined;
  const session = promptSession(d.call.member_token, d.call.env.secret);
  if (!isPhone(ua)) return { session, sante: false, installs: [], notice: { session: promptSession(d.call.member_token, d.call.env.secret, "install-notice"), twc: twcFlag, sante: santeFlag } };
  const sante = santeFlag && !twcFlag;
  const apps = appLinks(d.appUrl ?? mobileAppsFor(d.call.request));
  return {
    session,
    sante,
    installs: sante ? installLinks(apps, ua) : [],
    ...(twcFlag ? { twc: { session: promptSession(d.call.member_token, d.call.env.secret, "twc-home-prompt"), device: /Android/i.test(ua) ? ("android" as const) : ("ios" as const), next: santeFlag, video: twcHomeVideoEmbed(), stream: twcStream(), hint: iosHint(ua) ?? undefined } } : {}),
  };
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

/** "I already added it" (and the silent confirm from the Home Screen app): the same shape as the Santé one, to Django's twc-home/confirm. */
export async function twcHomeConfirmPost(d: Dash): Promise<Response> {
  const signedOut = () => {
    const response = new Response(null);
    clearCookie(response, d.call.request, MEMBER);
    return json({ ok: false, signed_out: true, redirect: signedOutPath(d.call.request) }, 401, response);
  };
  if (!d.call.member_token) return json({ ok: false, signed_out: true, redirect: signedOutPath(d.call.request) }, 401);
  const r = await memberTwcHomeConfirm({ host: d.call.host, token: d.call.member_token }, d.calls);
  if (r.state === "ok") return json({ ok: true });
  if (r.state === "refused" && r.status === 401) return signedOut();
  if (r.state === "unavailable") return json({ ok: false }, 404);
  if (r.state === "failed") return json({ ok: false }, 503);
  return json({ ok: false }, 400);
}
