/* The Xendit pages of the Membership Pack checkout (ClickUp z8uq9mgkp1).

   - The pay page, /funnel/membership-pack/checkout/pay/: a place post answers a redirect to this same-origin page, and the
     page opens the Xendit invoice (an automatic continue, the link as the fallback). The policy's form-action 'self' would
     block a post answered with a redirect off this host, so the browser leaves by navigation, never by a form.
   - The return page, /funnel/membership-pack/checkout/return/: Xendit sends the buyer back here. It shows the payment's
     result and sends the buyer to log in (ClickUp z8uq9n1fhm, ruling PACK-SUCCESS-THEN-LOGIN), and keeps checking the
     status path (js/pack-return.js); it never marks anything paid, the webhook does. No pane shows a price or anything of
     the order, so the same page serves a buyer who only has the signed reference of the return address.
   Started from TWCinc's negosyoonline_sante_pack/return.html (card, class names). No CSRF field (a post is checked for its
   origin); no inline script (js/pack-return.js reads data- attributes). */
import { html, safe, type Markup } from "../../lib/html.ts";
import type { PayState } from "../../lib/pack-api.ts";
import { SIGN_IN_PATH } from "./member.ts";
import { ONBOARDING_PATH } from "./pack-onboarding.ts";
import { CHECKOUT_PATH, packDocument, type PackCtx } from "./pack-page.ts";

export const PAY_PATH = CHECKOUT_PATH + "pay/";
export const RETURN_PATH = CHECKOUT_PATH + "return/";
export const RETURN_STATUS_PATH = RETURN_PATH + "status/";


export const MSG_NOT_AVAILABLE_NOW = "Payment is not available right now.";

/** The result pages' words, as agreed (plan B of z8uq9n1fg8). Keep them together. */
export const WORDS = {
  paidTitle: "Payment successful",
  paidLine: "Do not pay again",
  paidNext: "Next, log in to add your delivery address and your Santé membership details.",
  paidHint: "Use the mobile number you entered at checkout. We will text you a code.",
  login: "Log in to your dashboard",
  confirmingTitle: "Confirming your payment",
  confirmingLine: "We are confirming your payment. Please do not pay again.",
  confirmingHelp: "You can log in once your payment is confirmed. This page updates by itself.",
  failedTitle: "Your payment did not go through",
  failedLine: "If money left your account, do not pay again. Contact the store.",
  continuePay: "Continue to payment",
  expiredTitle: "Your payment was not completed",
  expiredLine: "The payment page expired before we received a payment. If money left your account, do not pay again. Contact the store.",
  again: "Try again with the same package",
  unknownTitle: "We could not find your payment on this page",
  unknownLine: "If you already paid, do not pay again. Log in with the mobile number you entered at checkout.",
  reviewTitle: "We received your payment and are checking it",
  reviewLine: "Please do not pay again. If you have questions, contact the store.",
  trouble: "Wrong mobile number at checkout, or no code?",
  contact: "Contact the store",
} as const;

/** The panes of the return page. */
export type ReturnPane = "waiting" | "paid" | "failed" | "expired" | "unknown" | "mismatch" | "not_accepted" | "no_invoice";

/** The pane a server status opens on. The server's answer always wins: a failure address only matters while the order is
    still waiting. A bank-transfer state reaches here only by reference (with a cookie the route sends it to onboarding),
    and reads as "being checked". */
export function paneFor(state: PayState, failed = false): ReturnPane {
  switch (state) {
    case "waiting": return failed ? "failed" : "waiting";
    case "paid": return "paid";
    case "no_invoice": return "no_invoice";
    case "expired": return "expired";
    case "not_accepted": return "not_accepted";
    case "none": return "unknown";
    default: return "mismatch"; // mismatch, under_review, needs_attention
  }
}

export function payDocument(c: PackCtx, payUrl: string): Markup {
  return packDocument(c, {
    title: "Continue to payment",
    content: html`
<div class="pp-co"><div class="pp-co-wrap"><div class="pp-narrow"><div class="card" id="pack-pay" data-pay-url="${payUrl}">
<div class="spin" aria-hidden="true"></div>
<h1>Continue to payment</h1>
<a class="btn" href="${payUrl}" rel="noopener">Continue to payment</a>
</div></div></div></div>
`,
    scripts: ["js/pack-pay.js"],
  });
}

export type ReturnModel = {
  pane: ReturnPane;
  /** A refused Try again: shown above the pane. */
  error_message: string;
  /** Came back on the failure address: a waiting answer keeps the failed pane. */
  failed: boolean;
  /** Shown by the signed reference (or with one in the address): no third-party script, chat or popup, and no pay or retry
      link of the order. "" when the page is the cookie's own, at the clean address. */
  ref: string;
  /** The page is shown by reference, not by the cookie's order. */
  byRef: boolean;
  /** The server gave a pay address for the cookie's order. */
  canPay: boolean;
  /** Reload the clean address once paid, so the Purchase event can be sent. */
  reload: boolean;
};

export function returnDocument(c: PackCtx, m: ReturnModel): Markup {
  const pane = (name: ReturnPane, body: Markup): Markup => html`<div data-state="${name}"${m.pane === name ? "" : html` hidden`}>${body}</div><!--/${safe(name)}-->
`;
  /* The form keeps the address's reference, so a reload of its answer still finds the order. */
  const query = m.ref ? `?o=${encodeURIComponent(m.ref)}` : "";
  const form = (action: string, label: string): Markup => html`<form method="post" action="${RETURN_PATH}${query}"><input type="hidden" name="action" value="${action}"><button class="btn" type="submit">${label}</button></form>`;
  const login = html`<a class="btn" href="${SIGN_IN_PATH}">${WORDS.login}</a>`;
  const hasContact = !!(c.biz.contact_email || c.biz.contact_mobile);
  const trouble = html`<p><small>${WORDS.trouble} ${hasContact ? html`<a href="#store-contact">${WORDS.contact}</a>` : WORDS.contact}.</small></p>`;
  const polls = m.pane === "waiting" || m.pane === "failed" || m.pane === "expired";
  return packDocument(c, {
    title: "Your payment",
    noPolicyPopup: !!m.ref || m.byRef,
    content: html`
<div class="pp-co"><div class="pp-co-wrap"><div class="pp-narrow"><div class="card" id="pack-return" data-status-path="${RETURN_STATUS_PATH}" data-return-path="${RETURN_PATH}" data-onboarding-path="${ONBOARDING_PATH}" data-poll="${polls ? "1" : "0"}" data-failed="${m.failed ? "1" : "0"}" data-reload="${m.reload ? "1" : "0"}"${m.ref ? html` data-o="${m.ref}"` : ""}>
${m.error_message ? html`<div class="note bad" role="alert">${m.error_message}</div>` : ""}
${pane("waiting", html`
<div class="spin" aria-hidden="true"></div>
<h1>${WORDS.confirmingTitle}</h1>
<p>${WORDS.confirmingLine}</p>
<p>${WORDS.confirmingHelp}</p>
${login}
${trouble}`)}${pane("paid", html`
<h1>${WORDS.paidTitle}</h1>
<p><strong>${WORDS.paidLine}</strong></p>
<p>${WORDS.paidNext}</p>
${login}
<p><small>${WORDS.paidHint}</small></p>
${trouble}`)}${pane("failed", html`
<h1>${WORDS.failedTitle}</h1>
<p>${WORDS.failedLine}</p>
${m.byRef ? "" : html`<a class="btn" data-continue href="${PAY_PATH}"${m.canPay ? "" : html` hidden`}>${WORDS.continuePay}</a>`}`)}${pane("expired", html`
<h1>${WORDS.expiredTitle}</h1>
<p>${WORDS.expiredLine}</p>
${form("again", WORDS.again)}`)}${pane("unknown", html`
<h1>${WORDS.unknownTitle}</h1>
<p>${WORDS.unknownLine}</p>
${login}
${trouble}`)}${pane("mismatch", html`
<h1>${WORDS.reviewTitle}</h1>
<p>${WORDS.reviewLine}</p>`)}${pane("no_invoice", html`
<div class="note bad" role="alert">${MSG_NOT_AVAILABLE_NOW}</div>
<p>Your order is saved. Try again in a moment.</p>
${m.byRef ? "" : form("retry", "Try again")}`)}${pane("not_accepted", html`
<p>This payment was not accepted. Please contact the store.</p>`)}</div></div></div></div>
`,
    scripts: ["js/pack-return.js"],
  });
}
