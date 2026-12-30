/* MEMBER-HOST-REDIRECT (ClickUp z8uq9mrxth, Option B). The member dashboard is served only on STOREFRONT_MEMBER_HOST (the official
   Santé site's own host); the other hosts mapped to that same site (aliases, custom domains) serve funnels only. So a member route
   asked on such a host answers a redirect to the member host, same path and query. Every other site is left alone.
   Fails open: the setting unset, or the member host's own lookup failing, means no redirect (today's behaviour).
   Intended (Supervisor, with the Manager): while the API is down, a member-host answer that is still fresh (the 5 min memo here, or
   fetchSiteLookup's 60 s last-good answer) is a known-good mapping, so alias hosts of the member site keep redirecting meanwhile. */
import { fetchSiteLookup, type Site } from "./django.ts";
import { isSecure } from "./cookies.ts";
import { memberHost, memberSiteHost, storefrontEnv } from "./env.ts";
import { cleanHost, lookupHost, parseAliases } from "./host.ts";
import { redirect } from "./member.ts";
import { onInstallHost } from "./pwa.ts";
import { requestHost } from "./site.ts";
import { SIGN_IN_PATH } from "../views/sante/member.ts";

const MEMO_MS = 5 * 60 * 1000;
let memo: { host: string; id: string; at: number } | null = null;

/** Forget the remembered member site id (tests). */
export function resetMemberHostMemo(): void {
  memo = null;
}

async function memberSiteId(host: string, now: number): Promise<string | null> {
  if (memo && memo.host === `${host}|${memberSiteHost()}` && now - memo.at < MEMO_MS) return memo.id;
  /* STOREFRONT_MEMBER_SITE_HOST set: the member site is the site of that host, not of the member host (which the API cannot resolve). */
  const siteHost = memberSiteHost();
  const env = storefrontEnv();
  const found = await fetchSiteLookup(siteHost ? lookupHost(siteHost, parseAliases(env.hostAliases)) : host, env);
  if (!found || !("site" in found)) return null; // not served or the API unavailable: do not redirect
  memo = { host: `${host}|${memberSiteHost()}`, id: found.site.id, at: now };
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
  /* The raw Host header, not requestHost: with STOREFRONT_MEMBER_SITE_HOST the member host's own lookup host is the site host. */
  const raw = cleanHost(request.headers.get("host")).replace(/:\d+$/, "");
  const here = requestHost(request).replace(/:\d+$/, "");
  if (!here || raw === target || here === target) return "";
  return (await memberSiteId(target, now)) === site.id ? target : "";
}

/** The origin of the member host as this request should reach it: https when the request is secure, http otherwise (a local run), and the
    request's own port when it has one (the local kit). "" when no member host is set. */
export function memberOrigin(request: Request): string {
  const target = memberHost();
  if (!target) return "";
  const port = /:(\d+)$/.exec((request.headers.get("host") ?? "").trim())?.[1];
  return `${isSecure(request) ? "https" : "http"}://${target}${port ? `:${port}` : ""}`;
}

/** The origin of the member host for a link on a page of this request, or "" when the link stays relative: no member host is set, or this
    request is already on it. */
export function memberLinkBase(request: Request): string {
  const target = memberHost();
  if (!target) return "";
  const here = cleanHost(request.headers.get("host")).replace(/:\d+$/, "");
  return here === target ? "" : memberOrigin(request);
}

/** A redirect to the same path and query on the member host when this request is for a member route on another host of the
    member site; null otherwise. 308 keeps GET and HEAD as they are, 303 turns any other method into a GET. */
export async function memberRedirect(request: Request, site: Pick<Site, "id">): Promise<Response | null> {
  const target = await memberHostFor(request, site);
  if (!target) return null;
  const url = new URL(request.url);
  return redirect(`${memberOrigin(request)}${url.pathname}${url.search}`, request.method === "GET" || request.method === "HEAD" ? 308 : 303);
}

/** Onboarding finished on another host of the member site: the session cannot be used there, so the member signs in on the member host. */
export async function memberSignInRedirect(request: Request, site: Pick<Site, "id">): Promise<Response | null> {
  const target = await memberHostFor(request, site);
  return target ? redirect(`${memberOrigin(request)}${SIGN_IN_PATH}`) : null;
}

/** Where a visitor with no (or an ended) member session goes from a dashboard page: the store home, which on the member host would only send
    them back to /dashboard/ (that host's "/" is the dashboard), so there it is the sign-in page. */
export function signedOutPath(request: Request): string {
  return onInstallHost(request) ? SIGN_IN_PATH : "/";
}

const STORE_INBOX = /^\/dashboard\/partnership\/store-inbox(\/|$)/;

/** `location` as a redirect away from the page of this request. From the store Inbox it ends in "#", an EMPTY fragment: Facebook's return brings a one-use
    ticket in that page's fragment, a browser carries a fragment across a redirect that has none, and the page the visitor lands on may run a store's own
    tracking script (ClickUp z8uq9n1kk7). Every store and whatever the switches say. For every redirect that leaves the Inbox, signed out or not; never for
    the one to the member host (memberRedirect), which leads back to the Inbox and must keep the ticket. */
export function awayLocation(request: Request, location: string): string {
  return `${location}${STORE_INBOX.test(new URL(request.url).pathname) ? "#" : ""}`;
}

/** The Location of a signed-out redirect (session(), signedOut() and homePage() in dashboard-flow.ts). */
export function signedOutLocation(request: Request): string {
  return awayLocation(request, signedOutPath(request));
}

/** The member host's own "/" : a permanent redirect to the dashboard home. null on any other host, for any other site, and when no member host is set. */
export async function memberRootRedirect(request: Request, site: Pick<Site, "id">): Promise<Response | null> {
  const target = memberHost();
  if (!target || cleanHost(request.headers.get("host")).replace(/:\d+$/, "") !== target) return null;
  if (!(await isMemberSite(site))) return null;
  return redirect("/dashboard/", 308);
}
