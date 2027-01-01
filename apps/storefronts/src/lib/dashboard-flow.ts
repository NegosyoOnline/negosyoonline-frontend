/* The member dashboard Home, My Purchases and its posts, over the storefront API (TWCinc negosyoonline_sante_pack/dashboard.py).

   The member session is this server's `__Host-no_member` cookie, passed to Django as data. A 401 anywhere means the session is
   gone: the cookie is cleared and the visitor goes to the store home, as the Home route has always done. While the order is
   rejected the dashboard shows My Purchases only (the lock, whose panels moved off the Home): every other member page, the Home
   included, goes to /dashboard/purchases/. Every refusal re-renders My Purchases with TWCinc's own words in the panel it came from. A 404 is the neutral page: the pack is off, or the host is not served. */
import { appPromptFor } from "./app-prompt.ts";
import { randomBytes } from "node:crypto";
import { MEMBER, clearCookie } from "./cookies.ts";
import { PROOF_TOO_LARGE } from "./checkout-flow.ts";
import { fetchPack, isAffiliate, isStoreOwner, memberMe, membershipType, needsRegistrationForm, needsUsernameStep, saleOpen } from "./django.ts";
import { mobileAppsFor } from "./env.ts";
import type { AppLinkInput } from "../views/sante/app-links.ts";
import type { Member } from "./django.ts";
import { html, htmlResponse } from "./html.ts";
import { awayLocation, signedOutLocation } from "./member-host.ts";
import { redirect, type Call } from "./member.ts";
import {
  PROOF_MAX_BYTES, fetchOwnProof, memberOrders, memberPack, memberPackResubmit, memberRegistration, registrationDetails,
  registrationMobileSend, registrationMobileVerify,
  type Calls, type DeliveryAddress, type MemberPack, type MobileCheck, type OrderCard, type PackRefusal, type RegistrationCard,
} from "./pack-api.ts";
import { santeUsername, memberEmail } from "./pack-api.ts";
import { confirmEmailRedirect } from "./email-confirm-flow.ts";
import { memberNotices } from "./notices-api.ts";
import { neutralDocument, neutralNotFound } from "../views/neutral.ts";
import { HOME_PATH, PURCHASES_PATH, USERNAME_PATH, chrome, homeDocument, memberDocument } from "../views/sante/member.ts";
import { MEMBERSHIP_FORM_PATH } from "../views/sante/membership-form.ts";
import { KEPT_LINE, affiliateHomeBody } from "../views/sante/affiliate-home.ts";

const emailDoneNote = () => html`<div class="note" role="status" data-email-note="verified">Your email is confirmed.</div>`;
const keptNote = () => html`<div class="note" role="status" data-claim-note="kept">${KEPT_LINE}</div>`;
import { AFFILIATE_NO_PURCHASE_LINE, NO_PURCHASE_LINE, affiliatePurchasesHero, appOrdersContent, noPurchaseCard, noticesPanel, purchasesHero } from "../views/sante/member-dash.ts";
import { CAMPAIGNS, CAMPAIGN_1212, CAMPAIGN_JANUARY, CAMPAIGN_XMAS, CAMPAIGN_YEAR_END, parseState, saleCall, type SaleCampaign, type SaleState } from "./sale-1212.ts";
import { memberShop, SHOP_ROUTES } from "./member-shop.ts";
import { parseOrders, type ShopOrderRow } from "./shop-types.ts";
import { SALE_SCRIPTS, SALE_STYLES, saleSection, viewOf } from "../views/sante/sale-1212.ts";
import { upgradeVisible } from "./membership-upgrade-1212.ts";
import { UPGRADE_SCRIPTS, UPGRADE_STYLES, upgradePromo } from "../views/sante/upgrade-promo-1212.ts";
import { homeBody, type Contacts, type HomeInput, type RegistrationInfo } from "../views/sante/member-home.ts";
import { helpContent } from "../views/sante/member-pages.ts";
import { purchasesTimeline } from "../views/sante/pack-purchases.ts";
import { SALES_SCRIPTS, SALES_STYLES, salesHost } from "../views/sante/sales.ts";
import { memberAccount } from "./pack-api.ts";
import { LINK_PAGES, parseLinkPage, type LinkOrder } from "./link-orders.ts";
import { memberSales, planOf } from "./member-sales.ts";
import { parseOrder, type ShopOrderDetail } from "./shop-types.ts";
import { NO_ERRORS, homePanels, registrationInline, type PanelErrors, type TermsVersion } from "../views/sante/pack-member.ts";
import type { Site } from "../lib/django.ts";
import type { Markup } from "./html.ts";

/** `appUrl` is the Santé Mobile App link(s) for a test (a string is the single fallback link); a request reads the STOREFRONT_MOBILE_APP_URL* variables (src/lib/env.ts). */
/** `member` is set by session() once the member is read, so every page of the request draws the menu and the type label for that member. */
export type Dash = { site: Site; call: Call; calls: Calls; now?: Date; appUrl?: AppLinkInput; member?: Member };

const TRY_AGAIN = "Please try again shortly.";
const NO_MOBILE: MobileCheck = { pending: false, mobile: "", locked: false, code_sent_to: "", resend_in: 0, attempts_left: 5 };
export const HOME_SCRIPTS = ["js/pack-lock.js"];
const TERMS_SCRIPT = "js/pack-terms-popup.js";

export const RESUBMIT_FIELDS = [
  "account_id", "sender_bank", "reference_number", "sender_name", "sender_account_number", "amount_sent", "transferred_at",
] as const;

export function tryAgain(): Response {
  return htmlResponse(neutralDocument(TRY_AGAIN), 503);
}

export function signedOut(d: Dash): Response {
  const response = redirect(signedOutLocation(d.call.request));
  clearCookie(response, d.call.request, MEMBER);
  return response;
}

type Session = { member: Member } | { response: Response };

/** The member of this session, or the answer that ends the request. */
export async function session(d: Dash, opts: { affiliateOk?: boolean; emailGate?: boolean; formGate?: boolean } = {}): Promise<Session> {
  if (!d.call.member_token) return { response: redirect(signedOutLocation(d.call.request)) };
  const me = await memberMe({ host: d.call.host, token: d.call.member_token }, d.calls);
  if (me.state === "ok") {
    d.member = me.member;
    /* A legacy affiliate on a member-only page goes to their own Home with a short line (the backend would answer 403 affiliate_not_allowed): never a broken page.
       Home, the Account pages and the username pass affiliateOk (what an affiliate keeps). */
    if (!opts.affiliateOk && isAffiliate(me.member)) return { response: redirect(awayLocation(d.call.request, `${HOME_PATH}?notice=not-allowed`)) };
    /* ClickUp z8uq9mt9yx (SIGNIN-FORM-BEFORE-EMAIL): right after the SMS sign-in a member whose paid Membership Pack order has no finished Santé registration is held at
       /dashboard/membership-form/ from every member page, BEFORE the email gate below. Django says so in /me (registration_required, no extra read); an affiliate is never held.
       The form page and its post pass formGate: false (and emailGate: false, the form comes first); the confirm-email page and its posts keep this gate, so they send the member to the form first. */
    if (opts.formGate !== false && needsRegistrationForm(me.member)) return { response: redirect(awayLocation(d.call.request, MEMBERSHIP_FORM_PATH)) };
    /* ClickUp z8uq9mt8kh: a member whose email is not verified is held at /dashboard/confirm-email/ from every member page until Django says it is no longer
       `required`. Only a member whose /me says unverified costs the extra read; the confirm page and its posts pass emailGate: false. A failed read does not hold anyone. */
    if (opts.emailGate !== false && me.member.email_verified === false && !isAffiliate(me.member)) {
      const e = await memberEmail({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token }, d.calls);
      if (e.state === "refused" && e.status === 401) return { response: signedOut(d) };
      if (e.state === "ok" && e.required) return { response: confirmEmailRedirect(d.call.request) };
    }
    return { member: me.member };
  }
  if (me.state === "refused" && me.status === 401) return { response: signedOut(d) };
  if (me.state === "failed") return { response: tryAgain() };
  return { response: neutralNotFound() }; // switched off, or not a served site
}

/** USERNAME-FINAL-AT-ONBOARDING: a claimed Legacy distributor who has not confirmed their final username goes to /dashboard/username/ from every member page
    (Home, My Purchases and the pages that start the gate). The store owner is never held (needsUsernameStep), so their owner screens stay open. */
const stepRedirect = (m: Member): Response | null => (needsUsernameStep(m) ? redirect(USERNAME_PATH) : null);

type Args = { host: string; visitor_ip: string; token: string };
const args = (d: Dash): Args => ({ host: d.call.host, visitor_ip: d.call.visitor_ip, token: d.call.member_token });

type CardInfo = { since: string; username: string };
type Over = { pack_errors?: PanelErrors; reg_errors?: PanelErrors; posted?: Record<string, string> };

/** The page's own script (one View Details open at a time, no ring after a click, the unpaid orders' refresh and Pay buttons) and the receipt dialog's. */
const PURCHASES_SCRIPTS = ["js/pack-purchases.js", "js/pack-receipt.js"];

function render(
  d: Dash, member: Member, pack: MemberPack | null, reg: RegistrationCard | null, mobile: MobileCheck, over: Over, status = 200,
  terms: TermsVersion | null = null, order: OrderCard | null = null, all: OrderCard[] | null = [], sales: ShopOrderRow[] = [], shop: ShopOrderRow[] = [], xmas: ShopOrderRow[] = [], yearend: ShopOrderRow[] = [], link: LinkOrder[] = [], shopDetails: Record<string, ShopOrderDetail> = {}, card: CardInfo = { since: "", username: "" }, january: ShopOrderRow[] = [],
): Response {
  const posted = { ...(over.posted ?? {}), submit_key: randomBytes(12).toString("base64url") };
  const inTimeline = !!all && !!pack && all.some((c) => c.order_number === pack.order_number);
  const locked = !!pack?.lock;
  /* DELIVERY-ADDRESS-EXPLICIT (ClickUp z8uq9mt5z9): while the details form is open (and the card is not locked) it is drawn inside this order's purchase card in the timeline, not as a second card. */
  const inline = !!reg && !locked && inTimeline; // every state: the Membership row of the order is the one place the registration shows
  const panels = homePanels({ pack, registration: reg, mobile, pack_errors: over.pack_errors, reg_errors: over.reg_errors, posted, terms, order, timeline: inTimeline, inline_registration: inline });
  const selectOpen = locked || (inline && !!reg?.details_form); // the house dropdown: the lock dialog's and the details form's date of birth
  const addressOpen = !!reg?.needs_address && reg.details_form; // the details form carries the delivery block (and its picker)
  const scripts = ["js/pack-dashboard.js", ...(reg?.details_form ? ["js/pack-username-lc.js"] : []), ...(selectOpen ? ["js/pack-select.js"] : []), ...(locked ? HOME_SCRIPTS : []), ...(terms && reg?.terms_required && reg.details_form ? [TERMS_SCRIPT] : []), ...((mobile.pending && !mobile.locked) || addressOpen ? ["js/phone-box.js"] : []), ...(addressOpen ? ["js/pack-address.js"] : [])]; // phone-box.js: the +63 box of the mobile check and of the delivery block; pack-address.js: the delivery block's picker
  const ch = chrome(d.site, d.now, d.member, appPromptFor(d));
  const timeline = purchasesTimeline({ cards: all, name: member.full_name, tier: membershipType(member) === "distributor" ? "distributor" : "member", store: ch.store_name, noPurchaseLine: NO_PURCHASE_LINE, sales, xmas, yearend, january, shop, shopDetails, link, ...card, registration: inline && pack && reg ? { order_number: pack.order_number, form: reg.details_form ? registrationInline(reg, mobile, over.reg_errors ?? NO_ERRORS, posted, terms) : null, label: reg.label, line: reg.line, registered: reg.status === "registered" } : undefined });
  /* ORDERS-MENU (z8uq9mwhfr): a member's orders from their link are cards of the same timeline (ORDERS-MENU-MYPURCHASES-LAYOUT); their actions (Add shipping details, Update) need the pop-up script and host only when there is such a card. */
  const hasLink = link.length > 0;
  const content = html`<div class="pd" id="pp-dash-purchases">${purchasesHero()}${pack ? panels : all === null ? noPurchaseCard() : html``}${timeline}${hasLink ? salesHost() : ""}</div>`;
  return htmlResponse(memberDocument(ch, { title: "My Purchases", member: member.full_name, current: "purchases", content, scripts: [...new Set([...scripts, ...PURCHASES_SCRIPTS, ...(hasLink ? SALES_SCRIPTS : [])])], styles: [...new Set([...(selectOpen ? ["css/pack-select.css"] : []), ...(addressOpen ? ["css/pack-picker.css"] : []), "css/pack-purchases.css", "css/pack-receipt.css", ...(hasLink ? SALES_STYLES : [])])] }), status);
}

/** The Home: the hero, the Announcements & promos panel (nothing when there are none) and the slots M3 fills. A member whose order
    is rejected goes to My Purchases, where the lock dialog is. */
export async function homePage(d: Dash): Promise<Response> {
  /* Every read here is independent of the others' answers, so they start together (with the member's cookie only: no cookie, no read).
     They are checked in the same order as before: the session, the pack, then the order update and the notices; an answer that ends the
     request makes the rest unused. The order update is critical (a failure is said plainly), the rest only hide their own section. */
  if (!d.call.member_token) return redirect(signedOutLocation(d.call.request)); // what session() answers with no cookie, before anything is asked
  const [s, p, o, n, sale] = await Promise.all([
    session(d, { affiliateOk: true }), memberPack(args(d), d.calls), memberOrders(args(d), d.calls),
    memberNotices({ host: d.call.host, token: d.call.member_token }, d.calls),
    salesRead(d), // the sale blocks (12.12 Mega Sale z8uq9mr0fk, Christmas Wellness Gift Sale z8uq9mu87d, Year-End z8uq9mykg1): a failed or switched-off read only hides that block
  ]);
  if ("response" in s) return s.response;
  const hold = stepRedirect(s.member);
  if (hold) return hold;
  /* A legacy affiliate has no package, orders list or notices: their Home is the three-link page (those member reads were refused 403 affiliate_not_allowed; nothing of them is shown). */
  if (isAffiliate(s.member)) {
    /* An affiliate whose upgrade payment the owner rejected (the account went back to affiliate) has a locked pack: the same rejected card and Resubmit as a member's, on My Purchases.
       Any other member/pack answer for an affiliate (403, no order) leaves the promotion as it is. */
    if (p.state === "ok" && p.pack?.lock) return redirect(PURCHASES_PATH);
    const url = new URL(d.call.request.url);
    /* The promotion's link follows the Upgrade Sale: open now, it goes to the sale page; otherwise to the Membership Pack. A failed pack read means the Membership Pack. */
    const pack = await fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log);
    /* The 12.12 Membership Upgrade promo (ClickUp z8uq9mrcv8), at the very top: only inside its window by the server clock (or the dev preview), else nothing at all. */
    const up = upgradeVisible(d.now ?? new Date());
    return htmlResponse(homeDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), s.member.full_name, affiliateHomeBody({
      saleOpen: pack !== null && saleOpen(pack), canister: pack?.contents === "canister_shaker", first_name: s.member.full_name.trim().split(/\s+/)[0] ?? "", notAllowed: url.searchParams.get("notice") === "not-allowed",
      upgradePromo: up ? upgradePromo(up.phase, up.now) : undefined,
    }), up ? UPGRADE_SCRIPTS : [], up ? UPGRADE_STYLES : []));
  }
  if (p.state === "refused" && p.status === 401) return signedOut(d);
  if (p.state === "unavailable") return neutralNotFound();
  if (p.state === "ok" && p.pack?.lock) return redirect(PURCHASES_PATH);
  const dead = (r: { state: string; status?: number }) => r.state === "refused" && r.status === 401;
  if (dead(o) || dead(n)) return signedOut(d);
  const cards = o.state === "ok" ? o.cards : [];
  const input: HomeInput = {
    first_name: s.member.full_name.trim().split(/\s+/)[0] ?? "",
    membership_type: membershipType(s.member) === "distributor" ? "distributor" : "member", // an affiliate never reaches this body
    orders: o.state === "ok" ? { state: "ok", cards } : { state: "failed" },
    registration: registrationOf(p),
    notices: html`${new URL(d.call.request.url).searchParams.get("email") === "verified" ? emailDoneNote() : ""}${new URL(d.call.request.url).searchParams.get("claimed") === "kept" ? keptNote() : ""}${n.state === "ok" ? noticesPanel(n.notices) : html``}`, // after claiming an affiliate invite as an existing member or distributor
  };
  return htmlResponse(homeDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), s.member.full_name, homeBody(input, sale ? saleSection(sale.state, new Date(Date.parse(sale.state.server_now)), randomBytes(18).toString("base64url"), viewOf(sale.campaign)) : html``), [...(sale && sale.state.state !== "after" ? SALE_SCRIPTS : [])], sale && sale.state.state !== "after" ? SALE_STYLES : sale ? ["css/sale-1212.css"] : []));
}

/** A campaign's sale state for this member, or null (the site is not enabled for it, the read failed, or the answer is not the contract's shape). */
async function saleRead(d: Dash, campaign: SaleCampaign): Promise<SaleState | null> {
  if (!d.call.member_token) return null;
  const a = await saleCall({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan: { path: "state", payload: {}, multipart: false }, campaign }, d.calls);
  return a.state === "ok" && a.status === 200 ? parseState(a.body) : null;
}

const PHASE_RANK = { during: 0, before: 1, after: 2 } as const;
/** The one sale block the Home shows (ClickUp z8uq9mu87d): a campaign that is on sale now, else the one about to open, else an ended strip. Within a phase the newer campaign wins, so on Dec 16 the Christmas block replaces 12.12's
    and the Christmas block, once ended, is the only strip. 12.12 stays on while it runs, even though the Christmas sale is already "before". Null when no campaign answered: the Home then has no sale block. */
export function pickSale(reads: readonly { campaign: SaleCampaign; state: SaleState | null }[]): { campaign: SaleCampaign; state: SaleState } | null {
  let best: { campaign: SaleCampaign; state: SaleState } | null = null;
  for (const r of reads) {
    if (!r.state) continue;
    if (!best || PHASE_RANK[r.state.state] < PHASE_RANK[best.state.state]) best = { campaign: r.campaign, state: r.state };
  }
  return best;
}
async function salesRead(d: Dash): Promise<{ campaign: SaleCampaign; state: SaleState } | null> {
  const reads = await Promise.all(CAMPAIGNS.map(async (campaign) => ({ campaign, state: await saleRead(d, campaign) })));
  return pickSale(reads);
}

/** The member's own sale orders of a campaign (backend sale-1212/orders/ or sale-xmas/orders/), [] when the read fails, the sale is not enabled for the site (404) or the shape is wrong: My Purchases then shows the other orders alone. */
async function saleOrdersRead(d: Dash, campaign: SaleCampaign = CAMPAIGN_1212): Promise<ShopOrderRow[]> {
  if (!d.call.member_token) return [];
  const a = await saleCall({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan: { path: "orders", payload: {}, multipart: false }, campaign }, d.calls);
  return a.state === "ok" && a.status === 200 ? parseOrders(a.body) ?? [] : [];
}

/** The member's own Affiliate Shop orders (backend member/shop/orders/), [] on any refusal, failure or wrong shape. */
async function shopOrdersRead(d: Dash): Promise<ShopOrderRow[]> {
  if (!d.call.member_token) return [];
  const a = await memberShop({ ...args(d), plan: { path: SHOP_ROUTES.orders, payload: {}, multipart: false } }, d.calls);
  return a.state === "ok" && a.status === 200 ? parseOrders(a.body) ?? [] : [];
}

/** The orders other buyers placed through the member's referral link (backend member/sales/, 10 to a page, newest first): the first LINK_PAGES pages, so at most 50 orders. A failed or refused read ends the list where it is. */
async function linkOrdersRead(d: Dash): Promise<LinkOrder[]> {
  if (!d.call.member_token) return [];
  const rows: LinkOrder[] = [];
  for (let page = 1; page <= LINK_PAGES; page++) {
    const plan = planOf("GET", ["sales"], page > 1 ? { page: String(page) } : {});
    if (!plan) break;
    const a = await memberSales({ ...args(d), plan }, d.calls);
    const got = a.state === "ok" && a.status === 200 ? parseLinkPage(a.body) : null;
    if (!got) break;
    rows.push(...got.rows);
    if (!got.has_more) break;
  }
  return rows;
}

/** Each Affiliate Shop order's own read (lines, dates, courier, delivery address, invoice), by order id: the card's View Details, receipt and tracker need them (an unpaid order needs its invoice and can_pay_again). At most 20 reads; a failed read leaves that card with what its row has. */
async function shopDetailsRead(d: Dash, rows: ShopOrderRow[]): Promise<Record<string, ShopOrderDetail>> {
  const out: Record<string, ShopOrderDetail> = {};
  await Promise.all(rows.slice(0, 20).map(async (r) => {
    const a = await memberShop({ ...args(d), plan: { path: SHOP_ROUTES.order(r.id), payload: {}, multipart: false } }, d.calls);
    const detail = a.state === "ok" && a.status === 200 ? parseOrder(a.body) : null;
    if (detail) out[r.id] = detail;
  }));
  return out;
}

/** The same for the member's 12.12, Christmas or Year-End sale orders, through the campaign's own orders/<id> read. */
async function saleDetailsRead(d: Dash, rows: ShopOrderRow[], campaign: SaleCampaign): Promise<Record<string, ShopOrderDetail>> {
  const out: Record<string, ShopOrderDetail> = {};
  if (!d.call.member_token) return out;
  await Promise.all(rows.slice(0, 20).map(async (r) => {
    const a = await saleCall({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan: { path: `orders/${r.id}`, payload: {}, multipart: false }, campaign }, d.calls);
    const detail = a.state === "ok" && a.status === 200 ? parseOrder(a.body) : null;
    if (detail) out[r.id] = detail;
  }));
  return out;
}

/** The registration of the member pack read, in the Home's shape; null while benefits are off or the read failed. */
function registrationOf(p: Awaited<ReturnType<typeof memberPack>>): RegistrationInfo | null {
  const r = p.state === "ok" ? p.registration : null;
  return r ? { label: r.label, line: r.line, registered: r.status === "registered", member_id: r.sante_member_id, act: r.details_form } : null;
}

function contactsOf(d: Dash): Contacts {
  const b = chrome(d.site, d.now).biz;
  return { email: b.contact_email, mobile: b.contact_mobile, mobile_raw: b.contact_mobile_raw };
}

/** Help: this store's own contact details. It reads nothing but the session and the lock, so it stays reachable when order or catalog reads fail. */
export const helpPage = (d: Dash) => plainPage(d, "help", "Help", (url) => helpContent(contactsOf(d), url));

/** My Purchases: the member's payment card, and the registration card with its mobile check while the form is open. */
export async function purchasesPage(d: Dash, over: Over = {}, status = 200): Promise<Response> {
  /* The session, the pack and the order cards are independent reads with the member's token: they start together (no cookie, no read).
     They are checked in the same order as before (the session, the pack, the registration, the orders). */
  if (!d.call.member_token) return redirect(signedOutLocation(d.call.request)); // what session() answers with no cookie, before anything is asked
  /* ORDERS-MENU (z8uq9mwhfr): a legacy affiliate opens My Purchases too, with only their Affiliate Shop orders. The member-only reads (the order cards and the two sale lists) answer an affiliate 403, so they
     start only once the session says the member is not an affiliate; the pack read (the rejected-upgrade lock, which Home asks of an affiliate too) and the shop read go with the session. */
  const sessionP = session(d, { affiliateOk: true });
  const packP = memberPack(args(d), d.calls);
  const shopP = shopOrdersRead(d); // the member's own Affiliate Shop orders (same ruling): a refused (403, not an affiliate) or failed read only leaves them out
  const s = await sessionP;
  if ("response" in s) return s.response;
  const affiliate = isAffiliate(s.member);
  const wantsLink = !affiliate && !isStoreOwner(s.member); // the owner's orders are in the Command Center
  const salesP = affiliate ? Promise.resolve([] as ShopOrderRow[]) : saleOrdersRead(d); // the member's own 12.12 sale orders (SALE-1212-MY-PURCHASES): a failed or switched-off read only leaves them out
  const xmasP = affiliate ? Promise.resolve([] as ShopOrderRow[]) : saleOrdersRead(d, CAMPAIGN_XMAS); // the member's own Christmas Wellness Gift Sale orders (ClickUp z8uq9mu87d): same rule
  const yearendP = affiliate ? Promise.resolve([] as ShopOrderRow[]) : saleOrdersRead(d, CAMPAIGN_YEAR_END); // the member's own Year-End sale orders (ClickUp z8uq9mykg1): same rule
  const januaryP = affiliate ? Promise.resolve([] as ShopOrderRow[]) : saleOrdersRead(d, CAMPAIGN_JANUARY); // the member's own January sale orders: same rule
  const [p, o, sales, shop, xmas, yearend, january, link, shopDetails, acct] = await Promise.all([
    packP,
    // The Shipment line is the same member/orders card the app shows for this order; if that read fails the card keeps its plain text.
    affiliate ? null : memberOrders(args(d), d.calls),
    salesP,
    shopP,
    xmasP,
    yearendP,
    januaryP,
    wantsLink ? linkOrdersRead(d) : [], // the orders from the member's referral link: cards of the same timeline
    Promise.all([shopP.then((rows) => shopDetailsRead(d, rows)), salesP.then((rows) => saleDetailsRead(d, rows, CAMPAIGN_1212)), xmasP.then((rows) => saleDetailsRead(d, rows, CAMPAIGN_XMAS)), yearendP.then((rows) => saleDetailsRead(d, rows, CAMPAIGN_YEAR_END)), januaryP.then((rows) => saleDetailsRead(d, rows, CAMPAIGN_JANUARY))]).then((parts) => Object.assign({}, ...parts) as Record<string, ShopOrderDetail>), // one map by order id: the kinds never share an id
    memberAccount(args(d), d.calls), // the join date and username for the membership card (a failed read leaves them out)
  ]);
  const card = acct.state === "ok" ? { since: acct.member_since, username: acct.referral_username } : { since: "", username: "" };
  const hold = stepRedirect(s.member);
  if (hold) return hold;
  if (p.state === "refused" && p.status === 401) return signedOut(d);
  if (p.state === "unavailable") return neutralNotFound();
  /* An affiliate sees a rejected upgrade payment's card (member/pack/ answers it, and 403 otherwise); else only their Affiliate Shop orders. */
  if (affiliate && !(p.state === "ok" && p.pack?.lock)) return affiliatePurchases(d, s.member, shop, shopDetails, card);
  if (p.state !== "ok") return tryAgain();
  /* The registration card's mobile check and the terms version are independent reads (the first only while the registration form is open,
     the second only while the terms tick shows, which is the popup's active version): asked together. */
  const form = !!p.registration?.details_form;
  const showTerms = form && !!p.registration?.terms_required;
  const [r, agreement] = await Promise.all([
    form ? memberRegistration(args(d), d.calls) : null,
    showTerms ? fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log) : null,
  ]);
  let mobile = NO_MOBILE;
  if (r && r.state === "ok") mobile = r.mobile;
  const terms: TermsVersion | null = showTerms ? { version: agreement?.agreement?.id ?? null } : null;
  let order: OrderCard | null = null;
  if (o && o.state === "refused" && o.status === 401) return signedOut(d);
  if (p.pack && p.pack.payment_status === "verified" && o && o.state === "ok") order = o.cards.find((c) => c.order_number === p.pack!.order_number) ?? null;
  return render(d, s.member, p.pack, p.registration, mobile, over, status, terms, order, o && o.state === "ok" ? o.cards : null, sales, shop, xmas, yearend, link, shopDetails, card, january);
}

/** My Purchases for a legacy affiliate (ORDERS-MENU, z8uq9mwhfr): the same page as a member's (membership card, timeline) with their Affiliate Shop orders as cards, and nothing member-only (no pack, registration or receipts). */
function affiliatePurchases(d: Dash, member: Member, shop: ShopOrderRow[], shopDetails: Record<string, ShopOrderDetail>, card: CardInfo): Response {
  const ch = chrome(d.site, d.now, d.member, appPromptFor(d));
  const timeline = purchasesTimeline({ cards: [], name: member.full_name, tier: "member", store: ch.store_name, noPurchaseLine: AFFILIATE_NO_PURCHASE_LINE, shop, shopDetails, affiliate: true, ...card });
  const content = html`<div class="pd" id="pp-dash-purchases">${affiliatePurchasesHero()}${timeline}</div>`;
  return htmlResponse(memberDocument(ch, { title: "My Purchases", member: member.full_name, current: "purchases", content, scripts: PURCHASES_SCRIPTS, styles: ["css/pack-purchases.css", "css/pack-receipt.css"] }));
}

/** A page with no data of its own (Affiliate Hub, Orders): the signed-in member, the lock rule, the content. */
async function plainPage(d: Dash, key: string, title: string, content: (appUrl: AppLinkInput) => Markup): Promise<Response> {
  const g = startGate(d);
  const s = await g.session;
  if ("response" in s) return s.response;
  const locked = await g.lock;
  if (locked) return locked;
  const doc = memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title, member: s.member.full_name, current: key, content: content(d.appUrl ?? mobileAppsFor(d.call.request)), scripts: [] });
  return htmlResponse(doc);
}

/** Members order in the app; there is no earnings figure and no referral link here (held). */
export const affiliatePage = (d: Dash) => plainPage(d, "affiliate", "Affiliate Hub", (url) => appOrdersContent("Affiliate Hub", url));

/** Whether the dashboard is locked to My Purchases (the order is rejected): other member pages use this. */
export async function lockedHome(d: Dash): Promise<Response | null> {
  const p = await memberPack(args(d), d.calls);
  if (p.state === "ok" && p.pack?.lock) return redirect(awayLocation(d.call.request, PURCHASES_PATH));
  return null;
}

/** The session read and the lock read, started together (the session first): `const g = startGate(d); const s = await g.session; ...; const locked = await g.lock;`.
    Both are reads with the member's token, and the page checks them in the same order as before (the session first, then the lock), so
    the answer is the same; the lock read is unused when the session ends the request. With no member cookie only the session runs
    (it answers the redirect to the store home), so nothing is asked. */
export function startGate(d: Dash, opts: { affiliateOk?: boolean } = {}): { session: Promise<Session>; lock: Promise<Response | null> } {
  const session_ = session(d, opts).then((s): Session => {
    const hold = "member" in s ? stepRedirect(s.member) : null;
    return hold ? { response: hold } : s;
  });
  const lock = d.call.member_token ? lockedHome(d) : Promise.resolve(null);
  lock.catch(() => undefined); // never an unhandled rejection when the session ended the request first; awaiting it still throws
  return { session: session_, lock };
}

const statusOf = (r: PackRefusal): number => (r.status === 429 ? 429 : 200);

/** A refusal shown where it came from. `field_errors` carry the field messages; `message` the rest. */
function errorsOf(r: PackRefusal): PanelErrors {
  return { error_message: r.message, field_errors: r.fields };
}

/** POST /dashboard/pack/resubmit/: the new proof of a rejected order. */
export async function resubmitPost(d: Dash, form: FormData): Promise<Response> {
  const s = await session(d, { affiliateOk: true }); // a rejected upgrade's affiliate may resubmit (member/pack/resubmit/); Django refuses any other affiliate
  if ("response" in s) return s.response;
  const text: Record<string, string> = {};
  let proof: File | null = null;
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") text[key] = value;
    else if (key === "proof") proof = value;
  }
  if (proof && proof.size > PROOF_MAX_BYTES) {
    return purchasesPage(d, { pack_errors: { error_message: "Check the highlighted fields.", field_errors: { proof: PROOF_TOO_LARGE } }, posted: text });
  }
  const out = new FormData();
  const a = args(d);
  out.append("host", a.host);
  out.append("visitor_ip", a.visitor_ip);
  out.append("token", a.token);
  out.append("submit_key", text.submit_key ?? "");
  for (const name of RESUBMIT_FIELDS) out.append(name, text[name] ?? "");
  if (proof && proof.size > 0) out.append("proof", proof, proof.name || "proof");
  const r = await memberPackResubmit(out, d.calls);
  if (r.state === "ok") return redirect(PURCHASES_PATH);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.status === 401) return signedOut(d);
  if (r.code === "not_rejected") return redirect(PURCHASES_PATH); // nothing to resubmit: My Purchases shows where the order stands
  const posted = { ...text };
  return purchasesPage(d, { pack_errors: errorsOf(r), posted }, statusOf(r));
}

type Kind = "mobile_send" | "mobile_verify" | "details";

/** POST /dashboard/registration/...: the mobile check and the details form, shown in the card or the lock dialog. */
export async function registrationPost(d: Dash, kind: Kind, text: Record<string, string>): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  const a = args(d);
  const r =
    kind === "mobile_send" ? await registrationMobileSend({ ...a, mobile: (text.mobile ?? "").trim() || undefined }, d.calls)
    : kind === "mobile_verify" ? await registrationMobileVerify({ ...a, code: (text.code ?? "").trim() }, d.calls)
    : await registrationDetails({ ...a, date_of_birth: (text.date_of_birth ?? "").trim(), ...dobParts(text), desired_username: santeUsername(text.desired_username), alternate_username: santeUsername(text.alternate_username), ...termsOf(text), ...addressOf(text) }, d.calls);
  if (r.state === "ok") return redirect(`${PURCHASES_PATH}#pp-dash-orders`); // the order cards (the registration card is gone once saved)
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "failed") return tryAgain();
  if (r.status === 401) return signedOut(d);
  const posted = { ...text };
  delete posted.code; // a wrong code is never put back
  if (r.code === "agreement_changed") delete posted.terms; // the terms moved on: the member agrees to the new version, not the one they ticked
  return purchasesPage(d, { reg_errors: errorsOf(r), posted }, statusOf(r));
}

/** The terms tick and the version it was shown against, as the onboarding details step posts them. The form carries them
    only while the registration read says terms_required, so a form without them posts neither. */
export function termsOf(text: Record<string, string>): { terms?: boolean; agreement_version_id?: string } {
  if (!("agreement_version_id" in text)) return {};
  return { terms: !!text.terms, agreement_version_id: /^[0-9]{1,9}$/.test(text.agreement_version_id ?? "") ? text.agreement_version_id : "" };
}

/** The Month / Day / Year selects of the details form; the backend reads them when date_of_birth is empty. Digits only, nothing else goes on. */
export function dobParts(text: Record<string, string>): { dob_year?: string; dob_month?: string; dob_day?: string } {
  if (!("dob_year" in text || "dob_month" in text || "dob_day" in text)) return {};
  const n = (v: string | undefined): string => (v !== undefined && /^[0-9]{1,4}$/.test(v) ? v : "");
  return { dob_year: n(text.dob_year), dob_month: n(text.dob_month), dob_day: n(text.dob_day) };
}

const ADDRESS_FIELDS = ["receiver_name", "receiver_mobile", "line", "barangay", "city", "province", "landmark", "zip"] as const;

/** The +63 box posts the ten local digits (9XX XXX XXXX); the API takes 09... or +63.... Anything else goes on as typed, for the server to refuse. */
function mobileBody(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (/^9\d{9}$/.test(d)) return `0${d}`;
  if (/^639\d{9}$/.test(d)) return `0${d.slice(2)}`;
  return raw.trim();
}

/** The delivery block of the details form (ClickUp z8uq9mt5z9): receiver, place, landmark and ZIP. The ZIP the server derives from the barangay; omitted when nothing was typed. */
export function addressOf(text: Record<string, string>): { delivery_address?: DeliveryAddress } {
  const a = Object.fromEntries(ADDRESS_FIELDS.map((k) => [k, (text[k] ?? "").trim()])) as DeliveryAddress;
  if (a.receiver_mobile) a.receiver_mobile = mobileBody(a.receiver_mobile);
  return ADDRESS_FIELDS.some((k) => a[k]) ? { delivery_address: a } : {};
}

const PROOF_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

/** GET /dashboard/pack/proof/<id>/: the member's own proof, sent on from this host with no store and no sniffing. */
export async function proofGet(d: Dash, id: string): Promise<Response> {
  if (!d.call.member_token || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return neutralNotFound();
  const file = await fetchOwnProof({ ...args(d), proof_id: id }, d.calls);
  if (!file) return neutralNotFound();
  const type = file.contentType.split(";")[0].trim().toLowerCase();
  if (!PROOF_TYPES.has(type)) return neutralNotFound();
  return new Response(file.bytes, {
    headers: {
      "Content-Type": type, "Content-Disposition": "inline", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex",
    },
  });
}

export { NO_ERRORS };
