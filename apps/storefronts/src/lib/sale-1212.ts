/* The 12.12 Mega Sale, on the member Dashboard Home (ClickUp z8uq9mr0fk; Coach Ed, SALE-1212-ANSWERS, 2026-12-08: it lives on Home, not on a page of its own; backend contract /storefront/v1/sale-1212/{state,quote,orders/place,orders/<id>/pay}/). Adapted from the Affiliate Shop's
   flow (src/lib/shop-flow.ts, member-shop.ts): the page reads state/ on the server, the page script calls this storefront's proxy (/dashboard/sale-1212/api/<rest>), and the
   proxy passes the member's session cookie, the host and the visitor address to Django as data. Django owns the prices, the bundles, the clock, eligibility and stock; nothing
   here decides them. The pure helpers (cart math, countdown) mirror public/assets/sante/js/sale-1212.js, which shows the same sums before a quote has answered. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";
import type { Dash } from "./dashboard-flow.ts";

/* A sale campaign is a config, not a fork (ClickUp z8uq9mu87d, XMAS-FE): the 12.12 Mega Sale and the Christmas Wellness Gift Sale share this file, the view, the page script and the sheet.
   `slug` is the backend's path segment (/storefront/v1/<slug>/...), `api` the same-origin proxy, `returnPath` and `ordersPath` the dashboard pages. Copy and art are in the view (src/views/sante/sale-1212.ts). */
export type SaleCampaign = { key: "1212" | "xmas" | "yearend" | "january"; slug: string; api: string; returnPath: string; ordersPath: string };
export const CAMPAIGN_1212: SaleCampaign = { key: "1212", slug: "sale-1212", api: "/dashboard/sale-1212/api", returnPath: "/dashboard/sale-1212/return/", ordersPath: "/dashboard/sale-1212/orders/" };
export const CAMPAIGN_XMAS: SaleCampaign = { key: "xmas", slug: "sale-xmas", api: "/dashboard/sale-xmas/api", returnPath: "/dashboard/sale-xmas/return/", ordersPath: "/dashboard/sale-xmas/orders/" };
/** The Year-End Mega Clearance Sale (ClickUp z8uq9mykg1; backend campaign year_end_2026). */
export const CAMPAIGN_YEAR_END: SaleCampaign = { key: "yearend", slug: "sale-year-end", api: "/dashboard/sale-year-end/api", returnPath: "/dashboard/sale-year-end/return/", ordersPath: "/dashboard/sale-year-end/orders/" };
/** The January Stock-Up Sale (parent task z8uq9mywgt; backend campaign january_2027). */
export const CAMPAIGN_JANUARY: SaleCampaign = { key: "january", slug: "sale-january", api: "/dashboard/sale-january/api", returnPath: "/dashboard/sale-january/return/", ordersPath: "/dashboard/sale-january/orders/" };
/** Newest first: the order a tie between two campaigns in the same phase is settled in. */
export const CAMPAIGNS: readonly SaleCampaign[] = [CAMPAIGN_JANUARY, CAMPAIGN_YEAR_END, CAMPAIGN_XMAS, CAMPAIGN_1212];
export const SALE_API = CAMPAIGN_1212.api;
export const SALE_RETURN_PATH = CAMPAIGN_1212.returnPath;
export const SALE_ORDERS_PATH = CAMPAIGN_1212.ordersPath;
export const MAX_QTY = 99;

export type SalePhase = "before" | "during" | "after";
export type SaleReason = "signed_out" | "affiliate" | "not_member" | "no_benefits";
export type SaleComponent = { code: string; name: string; qty: number; image_url: string };
export type SaleGift = { code: string; name: string; qty: number };
export type SaleBundle = {
  id: string; label: string; name: string; description: string; components: SaleComponent[]; gifts: SaleGift[];
  retail_centavos: number; price_centavos: number; savings_centavos: number; sold_out: boolean;
};
export type SaleState = {
  state: SalePhase; starts_at: string; ends_at: string; server_now: string; eligible: boolean; reason: SaleReason | null; bundles: SaleBundle[]; payment_methods: string[];
  /** The campaign's own id and title, when the backend sends them (the Christmas sale does; "" otherwise). */
  campaign: string; title: string;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const IMG = /^(https:\/\/|\/assets\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/;

/** A bundle's or a quote line's complimentary gifts; a missing or malformed list is no gifts. */
export function parseGifts(v: unknown): SaleGift[] {
  if (!Array.isArray(v)) return [];
  const out: SaleGift[] = [];
  for (const raw of v) { const g = obj(raw); const name = str(g.name).trim(); if (name) out.push({ code: str(g.code), name, qty: Math.max(1, int(g.qty)) }); }
  return out;
}

/** The state/ answer, or null when it is not the contract's shape. An image address that is not https (or the site's own) is dropped, never rendered. */
export function parseState(body: unknown): SaleState | null {
  const b = obj(body);
  if (b.state !== "before" && b.state !== "during" && b.state !== "after") return null;
  if (!Array.isArray(b.bundles) || Number.isNaN(Date.parse(str(b.server_now)))) return null;
  const bundles: SaleBundle[] = [];
  for (const raw of b.bundles) {
    const x = obj(raw);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(str(x.id)) || !Array.isArray(x.components)) return null;
    bundles.push({
      id: str(x.id), label: str(x.label), name: str(x.name), description: str(x.description),
      components: x.components.map((c) => { const k = obj(c); return { code: str(k.code), name: str(k.name), qty: int(k.qty), image_url: IMG.test(str(k.image_url)) ? str(k.image_url) : "" }; }),
      gifts: parseGifts(x.gifts),
      retail_centavos: int(x.retail_centavos), price_centavos: int(x.price_centavos), savings_centavos: int(x.savings_centavos), sold_out: x.sold_out === true,
    });
  }
  const reasons = ["signed_out", "affiliate", "not_member", "no_benefits"];
  return {
    state: b.state, starts_at: str(b.starts_at), ends_at: str(b.ends_at), server_now: str(b.server_now), eligible: b.eligible === true,
    reason: reasons.includes(str(b.reason)) ? (b.reason as SaleReason) : null, bundles,
    payment_methods: Array.isArray(b.payment_methods) ? b.payment_methods.filter((m): m is string => typeof m === "string") : [],
    campaign: str(b.campaign), title: str(b.title),
  };
}

/* ---- cart math (centavos); the server's quote/ is the figure that is charged, this is what shows before it answers ---- */
export type CartLine = { id: string; qty: number };
export type Totals = { retail: number; discount: number; subtotal: number; shipping: number; total: number; required: Record<string, number>; count: number };

export function cartTotals(bundles: readonly SaleBundle[], lines: readonly CartLine[]): Totals {
  let retail = 0, price = 0, count = 0;
  const required: Record<string, number> = {};
  for (const l of lines) {
    const b = bundles.find((x) => x.id === l.id);
    if (!b || l.qty < 1) continue;
    retail += b.retail_centavos * l.qty;
    price += b.price_centavos * l.qty;
    count += l.qty;
    for (const c of b.components) required[c.code] = (required[c.code] ?? 0) + c.qty * l.qty;
  }
  return { retail, discount: retail - price, subtotal: price, shipping: 0, total: price, required, count };
}

/** The whole-number percent off that every bundle shares, from the server's own SRP and savings; 0 when there is none or they differ. */
export function salePercent(bundles: readonly SaleBundle[]): number {
  const all = bundles.map((b) => (b.retail_centavos > 0 ? Math.round((b.savings_centavos / b.retail_centavos) * 100) : 0));
  return all.length && all.every((p) => p === all[0]) ? all[0]! : 0;
}

/* ---- the countdown ---- */
export type Parts = { d: number; h: number; m: number; s: number; left: number };
/** Whole days, hours, minutes and seconds from `nowMs` to `targetIso`, never below zero. */
export function countdownParts(targetIso: string, nowMs: number): Parts {
  const left = Math.max(0, Math.floor((Date.parse(targetIso) - nowMs) / 1000));
  return { d: Math.floor(left / 86400), h: Math.floor((left % 86400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60, left };
}
/** The instant the countdown runs to: the start before the sale, the end during it, none after. */
export function countdownTarget(s: Pick<SaleState, "state" | "starts_at" | "ends_at">): string {
  return s.state === "before" ? s.starts_at : s.state === "during" ? s.ends_at : "";
}

/* ---- the calls to Django ---- */
export type SalePlan = { path: string; payload: Obj; multipart: boolean };
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The contract call for a browser call (all POST), or null when the allow-list does not have it. `segments` are the path after /12-12-mega-sale/api/. */
export function planOf(method: string, segments: readonly string[], body: unknown = null): SalePlan | null {
  if (method !== "POST") return null;
  const rest = segments.join("/");
  const b = obj(body);
  if (rest === "state") return { path: "state", payload: {}, multipart: false };
  if (rest === "quote") return { path: "quote", payload: b.lines !== undefined ? { lines: b.lines } : {}, multipart: false };
  if (rest === "orders") return { path: "orders", payload: {}, multipart: false };
  if (segments.length === 2 && segments[0] === "orders" && ID.test(segments[1]) && segments[1] !== "place") return { path: `orders/${segments[1]}`, payload: {}, multipart: false };
  if (rest === "orders/place") return { path: "orders/place", payload: {}, multipart: true };
  if (segments.length === 3 && segments[0] === "orders" && ID.test(segments[1]) && segments[1] !== "place" && segments[2] === "pay") return { path: `orders/${segments[1]}/pay`, payload: {}, multipart: false };
  return null;
}

export const PASS = new Set([200, 201, 400, 401, 403, 404, 409, 413, 422, 429, 503]);
const TIMEOUT_MS = 15000;
export type SaleArgs = { host: string; token: string; visitor_ip?: string; plan: SalePlan; form?: FormData; campaign?: SaleCampaign };
export type SaleAnswer = { state: "ok"; status: number; body: unknown } | { state: "failed" };

/** One call to Django: JSON, or the multipart place form with host, token and visitor_ip added by the server (the browser's own copies are dropped). Never logs a token. */
export async function saleCall(a: SaleArgs, c: Calls & { env: Pick<StorefrontEnv, "apiBase" | "secret"> }): Promise<SaleAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: sale call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) { log("STOREFRONT_SERVER_SECRET is not set"); return { state: "failed" }; }
  const headers: Record<string, string> = { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json" };
  let body: FormData | string;
  if (a.plan.multipart && a.form) {
    const form = new FormData();
    for (const [k, v] of a.form.entries()) if (k !== "host" && k !== "token" && k !== "visitor_ip") form.append(k, v);
    form.append("host", a.host);
    form.append("token", a.token);
    if (a.visitor_ip) form.append("visitor_ip", a.visitor_ip);
    body = form;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ ...a.plan.payload, host: a.host, token: a.token, ...(a.visitor_ip ? { visitor_ip: a.visitor_ip } : {}) });
  }
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/${(a.campaign ?? CAMPAIGN_1212).slug}/${a.plan.path}/`, { method: "POST", headers, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { state: "failed" };
  }
  let json: unknown;
  try { json = await response.json(); } catch { log(`the API answered ${response.status} without JSON`); return { state: "failed" }; }
  if (!PASS.has(response.status)) { log(`the API answered ${response.status}`); return { state: "failed" }; }
  return { state: "ok", status: response.status, body: json };
}

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);
const BODY_MAX = 200_000;

/** /dashboard/<campaign>/api/<rest>: the page script's calls. Anything off the allow-list is a 404; a post from another site is refused by the route before this runs. A signed-out browser may read state/ and nothing else. */
export async function saleApi(d: Dash, segments: readonly string[], campaign: SaleCampaign = CAMPAIGN_1212): Promise<Response> {
  const method = d.call.request.method.toUpperCase();
  if (planOf(method, segments) === null) return refusal(404, "not_found", "Not found.");
  let body: unknown = null;
  let form: FormData | undefined;
  const type = d.call.request.headers.get("content-type") ?? "";
  if (Number(d.call.request.headers.get("content-length") ?? "0") > BODY_MAX) return refusal(413, "too_large", "That is too large to send.");
  try {
    if (type.startsWith("multipart/form-data")) form = await d.call.request.formData();
    else {
      const text = await d.call.request.text();
      if (text.length > BODY_MAX) return refusal(413, "too_large", "That is too large to send.");
      if (text.trim()) body = JSON.parse(text);
    }
  } catch { return refusal(400, "bad_request", "The request could not be read."); }
  if (body !== null && (typeof body !== "object" || Array.isArray(body))) return refusal(400, "bad_request", "The request could not be read.");
  const plan = planOf(method, segments, body);
  if (plan === null) return refusal(404, "not_found", "Not found.");
  if (plan.multipart && !form) return refusal(400, "bad_request", "The request could not be read.");
  if (!d.call.member_token && plan.path !== "state") return refusal(401, "signed_out", "Please sign in to continue.");
  const answer = await saleCall({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan, form, campaign }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}
