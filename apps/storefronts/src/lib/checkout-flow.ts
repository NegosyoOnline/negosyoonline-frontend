/* The checkout's steps, from TWCinc's site_views.checkout_view / _checkout_post / _place, over the storefront API.

   Django keeps the checkout token; this server keeps it in its own cookie (src/lib/cookies.ts CHECKOUT, 2 hours,
   sliding) and passes it as data. The pages:
     contact  name, mobile, email, the one payment card with the transfer sheet, the three ticks. A first-time buyer
              does contact and place in this one post; a returning buyer's mobile needs a code first, so the post
              stops at the code step (an uploaded file cannot wait across it) and the payment step asks again.
     code     6-digit code by SMS, for a returning buyer only.
     payment  the transfer sheet alone, after the code.
   Placed: 303 to the onboarding page, the cookie stays (it binds the onboarding to this order). A Xendit order goes to the
   pay page (or the return page when the invoice is not ready), never straight to Xendit: the policy's form-action 'self'
   would block a post answered with a redirect off this host.
   Every refusal renders the same page with TWCinc's own words, never a status page. A 429 keeps its status. */
import { randomBytes } from "node:crypto";
import { CHECKOUT, CHECKOUT_MAX_AGE, MEMBER, clearCookie, readMemberCookie, setCookie, FUNNEL, FUNNEL_MAX_AGE, fromUpgradePage } from "./cookies.ts";
import { fetchPack, isAffiliate, memberMe, packContents, packMethods, salePackage, salePackages, SALE_CODES, type Pack, type PackPackage, type Site } from "./django.ts";
import { htmlResponse, type Markup } from "./html.ts";
import { redirect } from "./member.ts";
import { placeFields } from "./meta.ts";
import {
  PROOF_MAX_BYTES, checkoutCodeSend, checkoutCodeVerify, checkoutContact, checkoutPlace, checkoutState,
  funnelOf, type Calls, type Funnel, type PackRefusal,
} from "./pack-api.ts";
import {
  AGREE_ERROR, MSG_CHECKOUT_EXPIRED, VERIFY_FIRST, checkoutDocument, checkoutModel,
  type CheckoutAccount, type CheckoutModel, type CheckoutStep,
} from "../views/sante/pack-checkout.ts";
import { packContext, pesos } from "../views/sante/pack-page.ts";
import { PAY_PATH, RETURN_PATH } from "../views/sante/pack-pay.ts";
import { landingDocument } from "../views/sante/pack-landing.ts";

export { ONBOARDING_PATH } from "../views/sante/pack-onboarding.ts";
import { ONBOARDING_PATH } from "../views/sante/pack-onboarding.ts";

/** The fields of the transfer sheet, in the order the buyer sees them. */
export const TRANSFER_FIELDS = [
  "account_id", "sender_bank", "reference_number", "sender_first_name", "sender_last_name",
  "sender_account_number", "amount_sent", "transferred_at",
] as const;
const TRANSFER_NAMES = new Set<string>([...TRANSFER_FIELDS, "proof"]);
export const PROOF_TOO_LARGE = `The file is too large. The limit is ${PROOF_MAX_BYTES / (1024 * 1024)} MB.`;
const TRY_AGAIN = "Please try again shortly.";
export const OFFER_CHANGED_LINE = "Our package offer changed while you were on this page. Please review your order below, then place it again.";

/** A signed-in affiliate opening the checkout (AFF-UPGRADE-SAME-ACCOUNT, Coach Ed, 2026-12-07): the purchase is tied to THEIR account, so the member session
    travels with the contact and place calls and Django upgrades that same account when the payment is confirmed. The contacts are theirs, shown locked. */
export type Affiliate = { member_token: string; full_name: string; mobile: string; email: string };

/** The affiliate of this request's member session, or null: no cookie, a dead session, a member or a distributor (they keep the anonymous checkout), or any failure. */
export async function affiliateOf(request: Request, host: string, calls: Calls): Promise<Affiliate | null> {
  const token = readMemberCookie(request, MEMBER);
  if (!token) return null;
  try {
    const me = await memberMe({ host, token }, { ...calls, log: calls.log ?? (() => {}) });
    if (me.state !== "ok" || !isAffiliate(me.member)) return null;
    return { member_token: token, full_name: me.member.full_name, mobile: me.member.mobile, email: me.member.email };
  } catch {
    return null;
  }
}

/** The name boxes of a locked contact: the first word, then the rest. */
function nameBoxes(full: string): { first_name: string; last_name: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return { first_name: parts[0] ?? "", last_name: parts.slice(1).join(" ") };
}

export type Flow = {
  site: Site;
  pack: Pack;
  host: string;
  visitor_ip: string;
  token: string; // the checkout cookie's value, "" for none
  calls: Calls;
  request: Request;
  now?: Date;
  /** The Meta notice or Pixel markup (src/lib/meta.ts). Set by the route for a GET only, so a refused post that
      shows the page again never fires a second PageView. */
  tracking?: Markup;
  /** The Upgrade Sale package this checkout is for, or null for the regular Membership Pack. Set by checkoutGet (from "?package=") and
      checkoutPost (from the posted "package"), and only ever a package the API lists while the sale is open. */
  chosen?: PackPackage | null;
  /** Set (by the route, from the member session) for a signed-in affiliate: the checkout is bound to their account. */
  affiliate?: Affiliate | null;
  /** The words shown when the buyer asked for a sale package that is no longer on sale. */
  sale_ended?: string;
  /** The funnel this checkout was opened from ("?funnel=" or the posted "funnel"); the Membership Pack page's own when not said. */
  funnel?: Funnel;
};

/** The Upgrade Sale is over for the buyer: the server's own words from a 409 sale_ended, else this line. */
export function saleEndedLine(pack: Pack): string {
  return `The Upgrade Sale ended on December 31. The Membership Pack is ${pesos(pack.price_centavos)}.`;
}

/** The package a request asks for: the sale package while the sale is open, else null with `ended` set when a sale package was asked for. */
export function choice(pack: Pack, code: string | null | undefined): { chosen: PackPackage | null; ended: string } {
  const chosen = salePackage(pack, code);
  const asked = (SALE_CODES as readonly string[]).includes(code ?? "");
  return { chosen, ended: asked && !chosen ? saleEndedLine(pack) : "" };
}

function withChoice(flow: Flow, code: string | null | undefined): Flow {
  const { chosen, ended } = choice(flow.pack, code);
  return { ...flow, chosen, sale_ended: ended };
}

/** The box shows 9XX XXX XXXX after a fixed +63; the services take 09XXXXXXXXX (TWCinc _local_mobile). */
export function localMobile(raw: string): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length === 10 && digits.startsWith("9") ? `0${digits}` : raw;
}

/** The buyer's name box pair as one name (TWCinc _contact_data). */
export function fullName(first: string, last: string): string {
  return [first, last].map((p) => p.trim()).filter(Boolean).join(" ");
}

function accountsOf(pack: Pack): CheckoutAccount[] {
  return pack.payment_accounts.map((a) => ({
    id: String(a.id ?? ""), kind: String(a.kind ?? ""), account_type: String(a.account_type ?? ""),
    provider_name: String(a.provider_name ?? ""), account_name: String(a.account_name ?? ""),
    account_number: String(a.account_number ?? ""), has_qr: a.has_qr === true,
  }));
}

function submitKey(): string {
  return randomBytes(12).toString("base64url");
}

function model(flow: Flow, step: CheckoutStep, over: Partial<CheckoutModel> = {}): CheckoutModel {
  const posted = over.posted ?? {};
  /* The buyer's last page showed another pack than the one on offer now (the canisters ran out, or came back): say so. */
  const shown = packContents(posted.contents);
  const changed = shown && flow.pack.contents && shown !== flow.pack.contents && !over.error_message
    ? { error_code: "offer_changed", error_message: OFFER_CHANGED_LINE } : {};
  return checkoutModel({
    contents: flow.chosen ? "" : flow.pack.contents ?? "",
    funnel: !flow.pack.contents ? "" : flow.chosen ? "upgrade_sale" : flow.funnel ?? "pack_page",
    step, submit_key: submitKey(), accounts: accountsOf(flow.pack), methods: packMethods(flow.pack),
    enrollment_held: posted.enrollment_authorized === "1",
    package: flow.chosen ?? null, sale_cards: flow.chosen ? salePackages(flow.pack) : [],
    sale_ended: flow.sale_ended ?? "",
    locked: flow.affiliate ? { ...nameBoxes(flow.affiliate.full_name), mobile: flow.affiliate.mobile, email: flow.affiliate.email } : null,
    ...over,
    ...changed,
  });
}

function page(flow: Flow, m: CheckoutModel, status = 200): Response {
  return htmlResponse(checkoutDocument({ ...packContext(flow.site, flow.pack, flow.now, flow.chosen ?? null), tracking: flow.tracking }, m), status);
}

function slide(response: Response, flow: Flow, value: string): Response {
  if (value) setCookie(response, flow.request, CHECKOUT, value, CHECKOUT_MAX_AGE);
  return response;
}

function forget(response: Response, flow: Flow): Response {
  if (flow.token) clearCookie(response, flow.request, CHECKOUT);
  return response;
}

/** An online order goes to the return page, whose "Try again" must open the funnel the order came from: remember the Upgrade page
    (no_funnel), and forget it for any other order. */
function rememberFunnel(response: Response, flow: Flow): Response {
  if (!flow.chosen && flow.funnel === "upgrade_sale" && flow.pack.contents) setCookie(response, flow.request, FUNNEL, "upgrade_sale", FUNNEL_MAX_AGE);
  else if (fromUpgradePage(flow.request)) clearCookie(response, flow.request, FUNNEL);
  return response;
}

function unavailable(flow: Flow): Response {
  return htmlResponse(landingDocument(packContext(flow.site, { ...flow.pack, available: false }, flow.now)));
}

/** A posted form's text fields, and its proof file. */
export async function readPost(request: Request): Promise<{ text: Record<string, string>; proof: File | null } | null> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return null;
  }
  const text: Record<string, string> = {};
  let proof: File | null = null;
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") text[key] = value;
    else if (key === "proof") proof = value;
  }
  return { text, proof };
}

function expiredPage(flow: Flow): Response {
  return forget(page(flow, model(flow, "contact", { error_code: "checkout_expired", error_message: MSG_CHECKOUT_EXPIRED })), flow);
}

function statusOf(r: PackRefusal): number {
  return r.status === 429 ? 429 : 200;
}

/* ---- GET ---------------------------------------------------------------------------------------------- */

export async function checkoutGet(asked: Flow): Promise<Response> {
  let code: string | null = null;
  let from: Funnel | undefined;
  try {
    const params = new URL(asked.request.url).searchParams;
    code = params.get("package");
    from = funnelOf(params.get("funnel"));
  } catch {
    code = null;
  }
  const flow = withChoice({ ...asked, funnel: from }, code);
  if (!flow.pack.available) return unavailable(flow);
  const base = { host: flow.host, visitor_ip: flow.visitor_ip };
  if (!flow.token) return page(flow, model(flow, "contact"));
  const state = await checkoutState({ ...base, token: flow.token }, flow.calls);
  if (state.state === "unavailable") return unavailable(flow);
  if (state.state === "failed") return page(flow, model(flow, "contact", { error_code: "unavailable", error_message: TRY_AGAIN }), 503);
  if (state.state === "refused") return forget(page(flow, model(flow, "contact")), flow); // a token that is gone or already used: start again
  const step: CheckoutStep = state.verified || !state.needs_code ? "payment" : "code";
  return slide(page(flow, model(flow, step, { mobile: state.mobile })), flow, flow.token);
}

/* ---- POST --------------------------------------------------------------------------------------------- */

/** The method this post asks for: its own pick if the site offers it, else the one the site has. */
function methodOf(flow: Flow, text: Record<string, string>): "direct" | "xendit" {
  const m = packMethods(flow.pack);
  if (text.pay_method === "xendit" && m.xendit) return "xendit";
  if (text.pay_method === "direct" && m.direct) return "direct";
  return m.direct ? "direct" : "xendit";
}

function placeForm(flow: Flow, token: string, text: Record<string, string>, proof: File | null, key: string): FormData {
  const form = new FormData();
  form.append("host", flow.host);
  form.append("visitor_ip", flow.visitor_ip);
  form.append("token", token);
  form.append("submit_key", key);
  if (flow.affiliate) form.append("member_token", flow.affiliate.member_token); // the session that binds this order to the affiliate's own account
  /* An Upgrade Sale order carries its package; the regular pack sends none, as before the sale. */
  if (flow.chosen) form.append("package", flow.chosen.code);
  /* January 2027 pack change: what the buyer was shown (never this server's own later read) and the funnel they came from. An older API
     sends no `contents` and takes neither. */
  if (flow.pack.contents) {
    const shown = packContents(text.contents);
    if (shown && !flow.chosen) form.append("contents", shown);
    form.append("funnel", flow.chosen ? "upgrade_sale" : flow.funnel ?? "pack_page");
  }
  form.append("visitor_ref", (text.visitor_ref ?? "").slice(0, 32)); // the visit this buyer came from (src/app/funnel/membership-pack/visit/route.ts); Django links it to the order
  const method = methodOf(flow, text);
  form.append("pay_method", method);
  if (method === "direct") for (const name of TRANSFER_FIELDS) form.append(name, text[name] ?? "");
  /* The Meta identifiers (consent "1", _fbp, _fbc, user agent, page address) go only after Accept on a site with a
     Pixel; Django reads them only with the consent, and builds Purchase and AddPaymentInfo from the order itself. */
  for (const [name, value] of Object.entries(placeFields(flow.request, flow.site, flow.now))) form.append(name, value);
  if (proof && method === "direct") form.append("proof", proof, proof.name || "proof");
  return form;
}

/** A place refusal, shown where the buyer can fix it: on the sheet it came from, with a returning buyer's
    unverified mobile sent to the code step. */
async function refusedPlace(
  flow: Flow, r: PackRefusal, token: string, text: Record<string, string>, from: "contact" | "payment",
): Promise<Response> {
  const post = text;
  if (r.code === "checkout_expired" || r.code === "checkout_used" || r.code === "no_contact") return expiredPage(flow);
  if (r.code === "mobile_not_verified") {
    const state = await checkoutState({ host: flow.host, visitor_ip: flow.visitor_ip, token }, flow.calls);
    const mobile = state.state === "ok" ? state.mobile : "";
    return slide(page(flow, model(flow, "code", { mobile, error_code: r.code, error_message: VERIFY_FIRST, posted: post })), flow, token);
  }
  const onSheet = Object.keys(r.fields).some((k) => TRANSFER_NAMES.has(k));
  const step: CheckoutStep = from === "contact" ? "contact" : "payment";
  const m = model(flow, step, {
    error_code: r.code, error_message: onSheet ? "Check the highlighted fields." : r.message,
    field_errors: r.fields, posted: post,
  });
  return slide(page(flow, m, statusOf(r)), flow, token);
}

async function place(
  flow: Flow, token: string, text: Record<string, string>, proof: File | null, from: "contact" | "payment", key: string,
): Promise<Response> {
  const method = methodOf(flow, text);
  if (method === "direct" && proof && proof.size > PROOF_MAX_BYTES) {
    const m = model(flow, from, { error_code: "invalid_proof", error_message: "Check the highlighted fields.", field_errors: { proof: PROOF_TOO_LARGE }, posted: text });
    return slide(page(flow, m), flow, token);
  }
  const placed = await checkoutPlace(placeForm(flow, token, text, proof, key), flow.calls);
  if (placed.state === "ok") {
    if (method === "xendit") return slide(rememberFunnel(redirect(placed.pay_url ? PAY_PATH : RETURN_PATH), flow), flow, token);
    return slide(redirect(ONBOARDING_PATH), flow, token);
  }
  if (placed.state === "unavailable") return unavailable(flow);
  if (placed.state === "failed") {
    return slide(page(flow, model(flow, from, { error_code: "unavailable", error_message: TRY_AGAIN, posted: text }), 503), flow, token);
  }
  if (placed.state === "refused" && placed.code === "sale_ended") {
    /* The sale closed while the buyer filled the page: nothing was stored. Show the regular checkout with the server's words. */
    const regular: Flow = { ...flow, chosen: null, sale_ended: placed.message || saleEndedLine(flow.pack) };
    return slide(page(regular, model(regular, from, { posted: text })), flow, token);
  }
  if (placed.state === "refused" && placed.code === "offer_changed") {
    /* Nothing was stored. Read the offer again, show it, and leave placing to the buyer. */
    const pack = await fetchPack(flow.host, flow.calls.env, flow.calls.fetchImpl, flow.calls.log);
    if (!pack) return slide(page(flow, model(flow, from, { error_code: "unavailable", error_message: TRY_AGAIN, posted: text }), 503), flow, token);
    const fresh: Flow = { ...flow, pack };
    if (!pack.available) return unavailable(fresh);
    return slide(page(fresh, model(fresh, from, { error_code: placed.code, error_message: OFFER_CHANGED_LINE, posted: text })), flow, token);
  }
  return refusedPlace(flow, placed, token, text, from);
}

async function contactPost(flow: Flow, text: Record<string, string>, proof: File | null): Promise<Response> {
  const base = { host: flow.host, visitor_ip: flow.visitor_ip };
  const show = (over: Partial<CheckoutModel>, status = 200) => page(flow, model(flow, "contact", { posted: text, ...over }), status);
  if (!text.agree) {
    return show({ error_code: "agreement_required", error_message: AGREE_ERROR, field_errors: { agree: AGREE_ERROR } });
  }
  /* A signed-in affiliate sends their own contacts and their session, never what the form posted (it is locked, and Django reads the session). */
  const own = flow.affiliate;
  const contact = await checkoutContact({
    ...base, token: flow.token,
    full_name: own ? own.full_name : fullName(text.first_name ?? "", text.last_name ?? ""),
    mobile: own ? own.mobile : localMobile(text.mobile ?? ""), email: own ? own.email : (text.email ?? "").trim(),
    enrollment_authorized: text.enrollment_authorized ?? "",
    ...(own ? { member_token: own.member_token } : {}),
  }, flow.calls);
  if (contact.state === "unavailable") return unavailable(flow);
  if (contact.state === "failed") return show({ error_code: "unavailable", error_message: TRY_AGAIN }, 503);
  if (contact.state === "refused") {
    if (contact.code === "checkout_expired") return expiredPage(flow);
    return show({ error_code: contact.code, error_message: contact.message, field_errors: contact.fields }, statusOf(contact));
  }
  const token = contact.token || flow.token;
  const state = await checkoutState({ ...base, token }, flow.calls);
  if (state.state !== "ok") return state.state === "unavailable" ? unavailable(flow) : slide(show({ error_code: "unavailable", error_message: TRY_AGAIN }, 503), flow, token);
  if (state.needs_code && !state.verified) {
    const sent = await checkoutCodeSend({ ...base, token }, flow.calls);
    const m = model(flow, "code", { mobile: state.mobile, ...(sent.state === "refused" ? { error_code: sent.code, error_message: sent.message, field_errors: sent.fields } : {}) });
    return slide(page(flow, m, sent.state === "refused" ? statusOf(sent) : 200), flow, token);
  }
  return place(flow, token, text, proof, "contact", text.submit_key ?? "");
}

export async function checkoutPost(asked: Flow, text: Record<string, string>, proof: File | null): Promise<Response | null> {
  const flow = withChoice({ ...asked, funnel: funnelOf(text.funnel) }, text.package);
  if (!flow.pack.available) return unavailable(flow);
  const action = text.action ?? "";
  const base = { host: flow.host, visitor_ip: flow.visitor_ip };
  /* The buyer saw a sale price and the sale has closed since (this server's own read of the API): never place the order at another price.
     Show the regular checkout with the notice instead; nothing is sent to Django. */
  if (flow.sale_ended && action === "contact") return page(flow, model(flow, "contact", { posted: text }));
  if (action === "contact") return contactPost(flow, text, proof);
  if (!flow.token) return expiredPage(flow);
  if (flow.sale_ended && action === "place") return slide(page(flow, model(flow, "payment", { posted: text })), flow, flow.token);
  if (action === "place") return place(flow, flow.token, text, proof, "payment", text.submit_key ?? "");
  if (action === "resend") {
    const sent = await checkoutCodeSend({ ...base, token: flow.token }, flow.calls);
    if (sent.state === "refused" && sent.code === "checkout_expired") return expiredPage(flow);
    const state = await checkoutState({ ...base, token: flow.token }, flow.calls);
    const mobile = state.state === "ok" ? state.mobile : "";
    const m = model(flow, "code", { mobile, posted: text, ...(sent.state === "refused" ? { error_code: sent.code, error_message: sent.message, field_errors: sent.fields } : {}) });
    return slide(page(flow, m, sent.state === "refused" ? statusOf(sent) : 200), flow, flow.token);
  }
  if (action === "verify") {
    const verified = await checkoutCodeVerify({ ...base, token: flow.token, code: (text.code ?? "").trim() }, flow.calls);
    const state = await checkoutState({ ...base, token: flow.token }, flow.calls);
    if (state.state === "refused" && state.code === "checkout_expired") return expiredPage(flow);
    const mobile = state.state === "ok" ? state.mobile : "";
    if (verified.state === "ok") return slide(page(flow, model(flow, "payment", { mobile, posted: text })), flow, flow.token); // posted: the pack the last page showed
    const over: Partial<CheckoutModel> =
      verified.state === "refused"
        ? { error_code: verified.code, error_message: verified.message, field_errors: verified.fields }
        : { error_code: "unavailable", error_message: TRY_AGAIN };
    return slide(page(flow, model(flow, "code", { mobile, ...over }), verified.state === "refused" ? statusOf(verified) : 200), flow, flow.token);
  }
  if (action === "change_number") {
    const state = await checkoutState({ ...base, token: flow.token }, flow.calls);
    return slide(page(flow, model(flow, "contact", { mobile: state.state === "ok" ? state.mobile : "" })), flow, flow.token);
  }
  return null; // an action this page does not know: the caller answers the neutral 404
}
