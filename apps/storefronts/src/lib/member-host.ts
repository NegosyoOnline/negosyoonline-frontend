/* MEMBER-HOST-REDIRECT (ClickUp z8uq9mrxth, Option B). The member dashboard is served only on STOREFRONT_MEMBER_HOST (the official
   Santé site's own host); the other hosts mapped to that same site (aliases, custom domains) serve funnels only. So a member route
   asked on such a host answers a redirect to the member host, same path and query. Every other site is left alone.
   Fails open: the setting unset, or the member host's own lookup failing, means no redirect (today's behaviour).
   Intended (Supervisor, with the Manager): while the API is down, a member-host answer that is still fresh (the 5 min memo here, or
   fetchSiteLookup's 60 s last-good answer) is a known-good mapping, so alias hosts of the member site keep redirecting meanwhile. */
import { fetchSiteLookup, type Site } from "./django.ts";
import { memberHost, storefrontEnv } from "./env.ts";
import { redirect } from "./member.ts";
import { requestHost } from "./site.ts";
import { SIGN_IN_PATH } from "../views/sante/member.ts";

const MEMO_MS = 5 * 60 * 1000;
let memo: { host: string; id: string; at: number } | null = null;

/** Forget the remembered member site id (tests). */
export function resetMemberHostMemo(): void {
  memo = null;
}

async function memberSiteId(host: string, now: number): Promise<string | null> {
  if (memo && memo.host === host && now - memo.at < MEMO_MS) return memo.id;
  const found = await fetchSiteLookup(host, storefrontEnv());
  if (!found || !("site" in found)) return null; // not served or the API unavailable: do not redirect
  memo = { host, id: found.site.id, at: now };
  return found.site.id;
}

/** True when `site` is the member site: the one the STOREFRONT_MEMBER_HOST setting names (the official Santé site). The check is by the site's
    id, not by the host of this request, so it holds on every host mapped to that site, before and after its custom host moves. Unset setting,
    member host not served or the API unavailable: false (the plain Santé look). The TWC team look is gated on it (src/lib/twc.ts). */
export async function isMemberSite(site: Pick<Site, "id">, now = Date.now()): Promise<boolean> {
  const target = memberHost();
  if (!target) return false;
  return (await memberSiteId(target, now)) === site.id;
}

/** The member host to send this request to, or "" when it is to be served here: the setting is unset, the request already
    is on the member host, the member site cannot be found, or `site` is another site than the member site. */
export async function memberHostFor(request: Request, site: Pick<Site, "id">, now = Date.now()): Promise<string> {
  const target = memberHost();
  if (!target) return "";
  const here = requestHost(request).replace(/:\d+$/, "");
  if (!here || here === target) return "";
  return (await memberSiteId(target, now)) === site.id ? target : "";
}

/** A redirect to the same path and query on the member host when this request is for a member route on another host of the
    member site; null otherwise. 308 keeps GET and HEAD as they are, 303 turns any other method into a GET. */
export async function memberRedirect(request: Request, site: Pick<Site, "id">): Promise<Response | null> {
  const target = await memberHostFor(request, site);
  if (!target) return null;
  const url = new URL(request.url);
  return redirect(`https://${target}${url.pathname}${url.search}`, request.method === "GET" || request.method === "HEAD" ? 308 : 303);
}

/** Onboarding finished on another host of the member site: the session cannot be used there, so the member signs in on the member host. */
export async function memberSignInRedirect(request: Request, site: Pick<Site, "id">): Promise<Response | null> {
  const target = await memberHostFor(request, site);
  return target ? redirect(`https://${target}${SIGN_IN_PATH}`) : null;
}
