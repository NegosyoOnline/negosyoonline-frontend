/* A signed-in member's Orders page and its proxy (ORDERS-PAGE-REWORK R-F5, ClickUp z8uq9mq7zw). Same rules as the other member pages (src/lib/sms-flow.ts): a dead session
   clears the cookie and goes to the store home; a rejected order goes to My Purchases. The store owner has their own Orders and is sent there. */
import { htmlResponse } from "./html.ts";
import { lockedHome, session, type Dash } from "./dashboard-flow.ts";
import { isStoreOwner } from "./django.ts";
import { memberSales, planOf, queryOf } from "./member-sales.ts";
import { redirect } from "./member.ts";
import { chrome, memberDocument, STORE_ORDERS_PATH } from "../views/sante/member.ts";
import { SALES_SCRIPTS, SALES_STYLES, salesContent } from "../views/sante/sales.ts";

/** GET /dashboard/sales/: the member's closed sales, read only. The owner goes to the store Orders. */
export async function salesPage(d: Dash): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  if (isStoreOwner(s.member)) return redirect(STORE_ORDERS_PATH);
  const locked = await lockedHome(d);
  if (locked) return locked;
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member), {
    title: "Orders", member: s.member.full_name, current: "sales", content: salesContent(), scripts: SALES_SCRIPTS, styles: SALES_STYLES,
  }));
}

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

/** /dashboard/sales/api/<rest>: the page script's two reads and the one address write, passed to Django when the allow-list has them. A signed-out browser is a 401 (the script goes to the store home). */
export async function salesApi(d: Dash, segments: readonly string[]): Promise<Response> {
  const method = d.call.request.method.toUpperCase();
  const query = queryOf(new URL(d.call.request.url).searchParams);
  if (planOf(method, segments, query) === null) return refusal(404, "not_found", "Not found.");
  if (!d.call.member_token) return refusal(401, "signed_out", "Please sign in again.");
  let body: unknown = null;
  if (method === "POST") {
    try {
      const text = await d.call.request.text();
      if (text.length > 20_000) return refusal(413, "too_large", "That is too large to send.");
      if (text.trim()) body = JSON.parse(text);
    } catch {
      return refusal(400, "bad_request", "The request could not be read.");
    }
    if (body !== null && (typeof body !== "object" || Array.isArray(body))) return refusal(400, "bad_request", "The request could not be read.");
  }
  const plan = planOf(method, segments, query, body);
  if (plan === null) return refusal(404, "not_found", "Not found.");
  const answer = await memberSales({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}
