/* The pay and return pages of a Xendit order, over the storefront API (ClickUp z8uq9mgkp1, z8uq9n1fhm; views: pack-pay.ts).

   Django keeps the order and reads the invoice; this server only asks "how is the buyer's payment" and shows the answer.
   A browser never marks an order paid. It asks with the checkout cookie's token and, when the return address carries one,
   the signed order reference "?o=" (both as data, never in a logged address of ours). The answer says which of the two
   found the order (`via`):
   - "token": the cookie's own order. A "?o=" naming it is dropped at once (303 to the clean address), so the reference is
     never on the page that may carry the Meta Purchase.
   - "ref": the buyer has no cookie (another address or browser, or after 2 hours). The page shows the result only: no
     pay link, no third-party script. A paid answer also carries the order box (package, amount, order number, time paid),
     shown by cookie and by reference.
   Nothing here ever redirects to the plain checkout; a checkout opens only on "Try again" after Django confirmed the old
   invoice is expired and unpaid. A bank-transfer answer with a cookie goes to the onboarding page as before. */
import { CHECKOUT, clearCookie, fromUpgradePage } from "./cookies.ts";
import { htmlResponse, type Markup } from "./html.ts";
import { postIsSameOrigin, redirect } from "./member.ts";
import { consentGiven, hasPixel, onboardingPurchase } from "./meta.ts";
import { checkoutPaymentStatus, type PaidInfo, type PayState } from "./pack-api.ts";
import type { ObFlow } from "./onboarding-flow.ts";
import { CHECKOUT_PATH, packContext } from "../views/sante/pack-page.ts";
import { ONBOARDING_PATH } from "../views/sante/pack-onboarding.ts";
import { PAY_PATH, RETURN_PATH, facebookPageUrl, paidBox, paneFor, payDocument, returnDocument, type ReturnModel } from "../views/sante/pack-pay.ts";
import { packageHref } from "../views/sante/upgrade-sale.ts";

const TRY_SHORTLY = "Please try again shortly.";
const BANK: readonly PayState[] = ["under_review", "needs_attention"];
/* Django's signed value ("payload:time:signature"); anything else is never sent on or written into a page. */
const REFERENCE = /^[A-Za-z0-9_.:-]{20,400}$/;

export const referenceOf = (value: unknown): string => (typeof value === "string" && REFERENCE.test(value) ? value : "");

type Asked = { has: boolean; ref: string; failed: boolean };

function asked(request: Request): Asked {
  let q: URLSearchParams;
  try {
    q = new URL(request.url).searchParams;
  } catch {
    q = new URLSearchParams();
  }
  return { has: q.has("o"), ref: referenceOf(q.get("o")), failed: q.get("r") === "failed" };
}

type Answer = { kind: "ok"; state: PayState; pay_url: string; package: string; byRef: boolean; retry_ok: boolean; paid: PaidInfo | null };
type Read = Answer | { kind: "unknown" } | { kind: "busy"; status: number } | { kind: "none" };

async function read(f: ObFlow, ref: string, ask: { retry?: boolean; recheck?: boolean } = {}): Promise<Read> {
  if (!f.token && !ref) return { kind: "unknown" };
  const answer = await checkoutPaymentStatus({ host: f.host, visitor_ip: f.visitor_ip, token: f.token, ...(ref ? { order_ref: ref } : {}), ...ask }, f.calls);
  if (answer.state === "ok") {
    /* An older API sends no `via` and ignores the reference: with one asked, it must not count as the cookie's own order. */
    const via = answer.via || (ref ? "ref" : "token");
    return { kind: "ok", state: answer.payment_status, pay_url: answer.pay_url, package: answer.package, byRef: via !== "token", retry_ok: answer.retry_ok, paid: answer.paid };
  }
  if (answer.state === "unavailable") return { kind: "none" };
  if (answer.state === "refused") return answer.code === "checkout_expired" ? { kind: "unknown" } : { kind: "busy", status: answer.status === 429 ? 429 : 200 };
  return { kind: "busy", status: 200 };
}

function page(f: ObFlow, m: Partial<ReturnModel> & Pick<ReturnModel, "pane">, status = 200, tracking?: Markup): Response {
  const model: ReturnModel = { error_message: "", failed: false, ref: "", byRef: false, canPay: false, reload: false, paid: null, facebook_url: facebookPageUrl(f.site.facebook_url), ...m };
  return htmlResponse(returnDocument({ ...packContext(f.site, f.pack, f.now), tracking }, model), status);
}

/** GET pay/: the interstitial that opens the invoice. Null is the neutral 404. */
export async function payGet(f: ObFlow): Promise<Response | null> {
  if (!f.token) return redirect(RETURN_PATH);
  const r = await read(f, "");
  if (r.kind === "none") return null;
  if (r.kind !== "ok") return redirect(RETURN_PATH);
  if (BANK.includes(r.state)) return redirect(ONBOARDING_PATH);
  if (r.state === "waiting" && r.pay_url) return htmlResponse(payDocument(packContext(f.site, f.pack, f.now), r.pay_url));
  return redirect(RETURN_PATH);
}

/** GET return/: where Xendit sends the buyer back. */
export async function returnGet(f: ObFlow): Promise<Response | null> {
  const a = asked(f.request);
  const r = await read(f, a.ref);
  if (r.kind === "none") return null;
  const shown = { failed: a.failed, ref: a.ref };
  if (r.kind === "unknown") return page(f, { pane: "unknown", ...shown, byRef: a.has });
  const canReload = () => hasPixel(f.site) && consentGiven(f.request); // only a page that may send the Purchase reloads once paid
  /* The page polls; the API may be back by then. */
  if (r.kind === "busy") return page(f, { pane: "waiting", ...shown, byRef: a.has, reload: !a.has && !!f.token && canReload() });
  if (!r.byRef) {
    if (a.has) return redirect(RETURN_PATH + (a.failed ? "?r=failed" : ""));
    if (BANK.includes(r.state)) return redirect(ONBOARDING_PATH);
  }
  const model = { pane: paneFor(r.state, a.failed), failed: a.failed, ref: r.byRef ? a.ref : "", byRef: r.byRef, canPay: !!r.pay_url, paid: r.paid ? paidBox(r.paid) : null };
  if (r.byRef) return page(f, model);
  /* The Purchase: the cookie's own paid order only, at this clean address; Django answers "first" once per order. */
  const tracking = r.state === "paid"
    ? await onboardingPurchase({ request: f.request, site: f.site, host: f.host, token: f.token, visitorIp: f.visitor_ip, env: f.calls.env, fetchImpl: f.calls.fetchImpl, log: f.calls.log })
    : undefined;
  const reload = r.state !== "paid" && canReload();
  return page(f, { ...model, reload }, 200, tracking);
}

/** A form on the reference page is posted under "Referrer-Policy: no-referrer", so the browser sends "Origin: null". Such a
    post is taken only with a reference in its address and when the browser does not say it came from elsewhere. It can only
    ask Django to look at the invoice again. */
export function returnPostAllowed(request: Request): boolean {
  if (postIsSameOrigin(request)) return true;
  const site = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === "null" && (site === null || site === "same-origin") && !!asked(request).ref;
}

/** POST return/: action "retry" asks for the missing invoice; action "again" asks whether a new checkout is safe. */
export async function returnPost(f: ObFlow, text: Record<string, string>): Promise<Response | null> {
  const again = text.action === "again";
  if (!again && text.action !== "retry") return null;
  const a = asked(f.request);
  const back = RETURN_PATH + (a.ref ? `?o=${encodeURIComponent(a.ref)}` : "");
  if (!f.token && (!again || !a.ref)) return redirect(back); // no usable cookie: nothing to retry
  const r = await read(f, a.ref, again ? { recheck: true } : { retry: true });
  if (r.kind === "none") return null;
  const by = { ref: a.ref, byRef: a.has };
  if (r.kind === "unknown") return again ? page(f, { pane: "unknown", ...by }) : redirect(back);
  if (r.kind === "busy") return page(f, { pane: again ? "waiting" : "no_invoice", error_message: TRY_SHORTLY, ...by }, r.status);
  if (again && r.state === "expired" && r.retry_ok) {
    /* By reference, the cookie holds another order, which may be paid or waiting: ask about it before it is dropped. */
    if (r.byRef && f.token) {
      const own = await read(f, "", { recheck: true });
      if (own.kind === "busy" || own.kind === "none") return page(f, { pane: "waiting", error_message: TRY_SHORTLY, ...by }, own.kind === "busy" ? own.status : 200);
      const finished = own.kind === "unknown" || own.state === "none" || (own.state === "expired" && own.retry_ok);
      if (!finished) return redirect(RETURN_PATH);
    }
    /* The funnel the order came from (no_funnel, set when it was placed); the payment-status answer does not say it. */
    const regular = fromUpgradePage(f.request) ? `${CHECKOUT_PATH}?funnel=upgrade_sale` : CHECKOUT_PATH;
    const response = redirect(r.package && r.package !== "regular" ? packageHref(r.package) : regular);
    if (f.token) clearCookie(response, f.request, CHECKOUT); // the old token has placed its order: the new checkout needs a new one
    return response;
  }
  if (!r.byRef) {
    if (BANK.includes(r.state)) return redirect(ONBOARDING_PATH);
    if (!again && r.state === "waiting" && r.pay_url) return redirect(PAY_PATH);
    if (!(again && r.state === "expired")) return redirect(RETURN_PATH);
  }
  return page(f, {
    pane: paneFor(r.state), ref: r.byRef ? a.ref : "", byRef: r.byRef, canPay: !!r.pay_url, paid: r.paid ? paidBox(r.paid) : null,
    error_message: again && r.state === "expired" ? TRY_SHORTLY : "",
  });
}

/** return/status/: what js/pack-return.js polls. GET asks with the cookie; POST also carries the reference, in its body.
    No answer from the API is a 503 without a state, and the page keeps waiting. `clean` tells a reference page that the
    cookie is this order's after all, so it can go to the clean address. `paid` is the order box's display strings, on a paid
    answer only. */
export async function returnStatus(f: ObFlow, posted?: string): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  const ref = referenceOf(posted);
  if (posted !== undefined && !ref) return Response.json({ state: "none" }, { headers });
  const r = await read(f, ref);
  if (r.kind === "unknown") return Response.json({ state: "none" }, { headers });
  if (r.kind === "none") return Response.json({}, { status: 404, headers });
  if (r.kind === "busy") return Response.json({}, { status: 503, headers });
  const state = r.byRef && BANK.includes(r.state) ? "mismatch" : r.state;
  return Response.json({ state, pay_url: state === "waiting" && !r.byRef ? r.pay_url : "", ...(r.paid ? { paid: paidBox(r.paid) } : {}), ...(ref && !r.byRef ? { clean: true } : {}) }, { headers });
}
