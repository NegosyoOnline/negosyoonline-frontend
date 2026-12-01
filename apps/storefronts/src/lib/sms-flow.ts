/* The distributor's SMS Marketing pages and their proxy (ClickUp z8uq9mn1rd). Same rules as the other member pages
   (src/lib/media-flow.ts): a dead session clears the cookie and goes to the store home; a rejected order goes to My Purchases;
   a member whose capabilities do not say sms_marketing goes to Home (the backend refuses them as well). The page scripts call
   POST/GET /dashboard/sms/api/<rest>, answered here by smsApi() through src/lib/member-sms.ts. */
import { htmlResponse } from "./html.ts";
import { lockedHome, session, type Dash } from "./dashboard-flow.ts";
import { canSmsMarketing } from "./django.ts";
import { memberSms, planOf, queryOf } from "./member-sms.ts";
import { redirect } from "./member.ts";
import { chrome, HOME_PATH, memberDocument } from "../views/sante/member.ts";
import { CONTACTS_SCRIPTS, SMS_SCRIPTS, SMS_STYLES, SMS_TITLES, contactsContent, smsContent, type SmsTab } from "../views/sante/sms.ts";

const BODY_MAX = 1_500_000; // a CSV is at most 1 MB of text (the script checks); a Vercel Function body is capped at 4.5 MB

/** Where a member who may not use SMS Marketing goes, or null when the page may open. */
async function gate(d: Dash): Promise<{ response: Response } | { name: string }> {
  const s = await session(d);
  if ("response" in s) return s;
  if (!canSmsMarketing(s.member)) return { response: redirect(HOME_PATH) };
  const locked = await lockedHome(d);
  if (locked) return { response: locked };
  return { name: s.member.full_name };
}

/** GET /dashboard/sms/, /dashboard/sms/bulk/, /dashboard/sms/schedule/ */
export async function smsPage(d: Dash, tab: SmsTab): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), {
    title: SMS_TITLES[tab], member: g.name, current: "sms", content: smsContent(tab), scripts: SMS_SCRIPTS, styles: SMS_STYLES,
  }));
}

/** GET /dashboard/contacts/ */
export async function contactsPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), {
    title: "Contacts", member: g.name, current: "sms", content: contactsContent(), scripts: CONTACTS_SCRIPTS, styles: SMS_STYLES,
  }));
}

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

/** /dashboard/sms/api/<rest>: the page scripts' calls, passed to Django when the allow-list has them. The cookie is the session; the browser sees
    only Django's own JSON. A signed-out browser is a 401 (the script then goes to the store home). */
export async function smsApi(d: Dash, segments: readonly string[]): Promise<Response> {
  const method = d.call.request.method.toUpperCase();
  if (planOf(method, segments, {}, {}) === null) return refusal(404, "not_found", "Not found.");
  const query = queryOf(new URL(d.call.request.url).searchParams);
  if (!d.call.member_token) return refusal(401, "signed_out", "Please sign in again.");
  let body: unknown = null;
  if (method === "POST" || method === "PATCH") {
    let text = "";
    try {
      text = await d.call.request.text();
    } catch {
      return refusal(400, "bad_request", "The request could not be read.");
    }
    if (text.length > BODY_MAX) return refusal(413, "too_large", "That is too large to send.");
    if (text.trim()) {
      try {
        body = JSON.parse(text);
      } catch {
        return refusal(400, "bad_request", "The request could not be read.");
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) return refusal(400, "bad_request", "The request could not be read.");
    }
  }
  const plan = planOf(method, segments, query, body);
  if (plan === null) return refusal(404, "not_found", "Not found.");
  const answer = await memberSms({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}
