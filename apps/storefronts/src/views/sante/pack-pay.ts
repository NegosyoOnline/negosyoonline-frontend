/* The Xendit pages of the Membership Pack checkout (ClickUp z8uq9mgkp1).

   - The pay page, /funnel/membership-pack/checkout/pay/: a place post answers a redirect to this same-origin page, and the
     page opens the Xendit invoice (an automatic continue, the link as the fallback). The policy's form-action 'self' would
     block a post answered with a redirect off this host, so the browser leaves by navigation, never by a form.
   - The return page, /funnel/membership-pack/checkout/return/: Xendit sends the buyer back here. It shows the payment's
     result and sends the buyer to log in (ClickUp z8uq9n1fhm, ruling PACK-SUCCESS-THEN-LOGIN), and keeps checking the
     status path (js/pack-return.js); it never marks anything paid, the webhook does. Only the success pane shows
     anything of the order (package, amount, order number, time paid: ruling PROMO-SUCCESS-PAGE-REDESIGN), and only from
     the server's paid answer, for the cookie and for the signed reference of the return address alike.
   Started from TWCinc's negosyoonline_sante_pack/return.html (card, class names). No CSRF field (a post is checked for its
   origin); no inline script (js/pack-return.js reads data- attributes). */
import { html, safe, type Markup } from "../../lib/html.ts";
import type { PaidInfo, PayState } from "../../lib/pack-api.ts";
import { SIGN_IN_PATH } from "./member.ts";
import { ONBOARDING_PATH } from "./pack-onboarding.ts";
import { CHECKOUT_PATH, packDocument, pesos, type PackCtx } from "./pack-page.ts";

export const PAY_PATH = CHECKOUT_PATH + "pay/";
export const RETURN_PATH = CHECKOUT_PATH + "return/";
export const RETURN_STATUS_PATH = RETURN_PATH + "status/";


export const MSG_NOT_AVAILABLE_NOW = "Payment is not available right now.";

/** The result pages' words, as agreed (plan B of z8uq9n1fg8). Keep them together. */
export const WORDS = {
  paidTitle: "Payment successful",
  paidLine: "Thank you! We've received your payment.",
  paidSteps: "Next steps",
  paidStep1: "Payment received",
  paidStep3: "Add your delivery address and membership details",
  paidHint: "Use the mobile number you entered at checkout. We'll text you a code.",
  paidTrouble: "Wrong mobile number or no code?",
  message: "Message the store",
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

/** The store's Messenger link, "" unless its Facebook link is a plain Page address: https, one of the hosts the backend
    accepts, one path segment that is not one of Facebook's own paths, and nothing else. */
const FACEBOOK_PAGE = /^https:\/\/(?:www\.|m\.)?facebook\.com\/([A-Za-z0-9.-]+)\/?$/;
const NOT_A_PAGE = new Set(["groups", "pages", "people", "profile", "share", "sharer", "watch", "events", "marketplace", "gaming",
  "reel", "reels", "stories", "story", "photo", "photos", "videos", "posts", "permalink", "hashtag", "search", "help", "login", "pg", "p",
  "messages", "dialog", "business", "settings", "home", "ads", "policies", "policy", "notifications", "friends", "bookmarks", "legal", "privacy", "plugins", "tr", "l",
  "about", "terms", "me", "recover", "checkpoint", "saved", "games"]);

export function messengerUrl(facebookUrl: string): string {
  const name = FACEBOOK_PAGE.exec(facebookUrl)?.[1] ?? "";
  const low = name.toLowerCase();
  if (!/[a-z0-9]/.test(low) || low.endsWith(".php") || NOT_A_PAGE.has(low)) return "";
  return `https://m.me/${name}`;
}

/** The order box's four values as they are shown; the page and the status answer both use it. "when" is "" with no time. */
export type PaidBox = { package: string; amount: string; order: string; when: string };

const PAID_AT = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

/** "December 29, 2026, 3:45 PM", put together here so a runtime's "at" or narrow space never shows. */
function paidWhen(iso: string): string {
  if (!iso) return "";
  const p = Object.fromEntries(PAID_AT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.month} ${p.day}, ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod}`;
}

export function paidBox(paid: PaidInfo): PaidBox {
  return {
    package: paid.package_name.normalize("NFC").replace(/(Sant)\u00E9/gi, "$1e"), // this pane writes "Sante"
    amount: pesos(paid.amount_centavos),
    order: paid.order_number,
    when: paidWhen(paid.paid_at),
  };
}

const PAID_ROWS: readonly [keyof PaidBox, string][] = [["package", "Package"], ["amount", "Amount paid"], ["order", "Order no."], ["when", "Date and time paid"]];

const CHECK = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5 5 9-10"/></svg>`;
const MESSENGER = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#0866ff" d="M12 2C6.4 2 2 6.1 2 11.6c0 2.9 1.2 5.4 3.1 7.1.2.1.3.4.3.6l.1 1.8c0 .6.6.9 1.1.7l2-.9c.2-.1.4-.1.5 0 .9.3 1.9.4 2.9.4 5.6 0 10-4.1 10-9.7S17.6 2 12 2z"/><path fill="#fff" d="m6 14.5 2.9-4.7c.5-.7 1.5-.9 2.2-.4l2.3 1.7c.2.2.5.2.7 0l3.1-2.4c.4-.3 1 .2.7.6L15 14c-.5.7-1.5.9-2.2.4l-2.3-1.7c-.2-.2-.5-.2-.7 0l-3.1 2.4c-.4.3-1-.2-.7-.6z"/></svg>`;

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
  /** The order box, only for a paid answer that carries it. */
  paid?: PaidBox | null;
  /** "" when the store's Facebook link is not a Page address. */
  messenger_url?: string;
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
  /* A paid page with no box has no box markup. A page that is not paid holds an empty, hidden one for the poll to fill. */
  const box = m.pane !== "paid" || m.paid ? html`<dl class="pp-paid-box" data-paid-box${m.paid ? "" : html` hidden`}>${PAID_ROWS.map(([key, label]) => {
    const value = m.pane === "paid" ? m.paid?.[key] ?? "" : "";
    if (m.pane === "paid" && !value) return "";
    return html`<div data-paid-row="${key}"${value ? "" : html` hidden`}><dt>${label}</dt><dd>${value}</dd></div>`;
  })}</dl>` : "";
  const contact = m.messenger_url
    ? html`<a class="btn ghost" href="${m.messenger_url}" target="_blank" rel="noopener noreferrer">${MESSENGER}${WORDS.message}</a>`
    : hasContact ? html`<a class="btn ghost" href="#store-contact">${WORDS.contact}</a>` : "";
  const help = contact || html`<p>${WORDS.contact}.</p>`;
  /* The panes that already say "contact the store" in words: the same button below them, or nothing (z8uq9n1hun). */
  const contactBelow = contact ? html`
<div class="pp-pay-help">${contact}</div>` : "";
  return packDocument(c, {
    title: "Your payment",
    noPolicyPopup: !!m.ref || m.byRef,
    content: html`
<div class="pp-co"><div class="pp-co-wrap"><div class="pp-narrow"><div class="card" id="pack-return" data-status-path="${RETURN_STATUS_PATH}" data-return-path="${RETURN_PATH}" data-onboarding-path="${ONBOARDING_PATH}" data-poll="${polls ? "1" : "0"}" data-failed="${m.failed ? "1" : "0"}" data-reload="${m.reload ? "1" : "0"}"${m.ref ? html` data-o="${m.ref}"` : ""}>
${m.error_message && m.pane !== "paid" ? html`<div class="note bad" role="alert" data-error>${m.error_message}</div>` : ""}
${pane("waiting", html`
<div class="spin" aria-hidden="true"></div>
<h1>${WORDS.confirmingTitle}</h1>
<p>${WORDS.confirmingLine}</p>
<p>${WORDS.confirmingHelp}</p>
${login}
${trouble}`)}${pane("paid", html`
<div class="pp-paid">
<div class="pp-paid-mark">${CHECK}</div>
<h1>${WORDS.paidTitle}</h1>
<p class="pp-paid-thanks">${WORDS.paidLine}</p>
${box}
<h2>${WORDS.paidSteps}</h2>
<ol class="pp-next" role="list">
<li class="done"><span class="n" aria-hidden="true">${CHECK}</span><span>${WORDS.paidStep1} <span class="pp-sr">(done)</span></span></li>
<li class="now" aria-current="step"><span class="n" aria-hidden="true">2</span><span>${WORDS.login} <span class="pp-sr">(current step)</span></span></li>
<li><span class="n" aria-hidden="true">3</span><span>${WORDS.paidStep3} <span class="pp-sr">(to do)</span></span></li>
</ol>
${login}
<p class="pp-paid-hint">${WORDS.paidHint}</p>
<div class="pp-paid-help">
<p>${WORDS.paidTrouble}</p>
${help}
</div>
</div>`)}${pane("failed", html`
<h1>${WORDS.failedTitle}</h1>
<p>${WORDS.failedLine}</p>
${m.byRef ? "" : html`<a class="btn" data-continue href="${PAY_PATH}"${m.canPay ? "" : html` hidden`}>${WORDS.continuePay}</a>`}${contactBelow}`)}${pane("expired", html`
<h1>${WORDS.expiredTitle}</h1>
<p>${WORDS.expiredLine}</p>
${form("again", WORDS.again)}${contactBelow}`)}${pane("unknown", html`
<h1>${WORDS.unknownTitle}</h1>
<p>${WORDS.unknownLine}</p>
${login}
${trouble}`)}${pane("mismatch", html`
<h1>${WORDS.reviewTitle}</h1>
<p>${WORDS.reviewLine}</p>${contactBelow}`)}${pane("no_invoice", html`
<div class="note bad" role="alert">${MSG_NOT_AVAILABLE_NOW}</div>
<p>Your order is saved. Try again in a moment.</p>
${m.byRef ? "" : form("retry", "Try again")}`)}${pane("not_accepted", html`
<p>This payment was not accepted. Please contact the store.</p>${contactBelow}`)}</div></div></div></div>
`,
    scripts: ["js/pack-return.js"],
  });
}
